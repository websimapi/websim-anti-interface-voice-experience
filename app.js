import * as websim from 'websim';

// Initialize the application
document.addEventListener('DOMContentLoaded', () => {
    // Check if there's an existing configuration in localStorage
    initializeApp();
    
    document.getElementById('startButton').addEventListener('click', startExperience);
});

// Initialize app and load configuration
function initializeApp() {
    const storedApp = localStorage.getItem('voiceApp');
    
    if (!storedApp) {
        // First time setup - create default configuration
        const defaultConfig = createDefaultConfig();
        saveAppConfig(defaultConfig);
    }
}

// Request microphone permission explicitly
async function requestMicrophonePermission() {
    try {
        const permissionMessage = document.getElementById('permissionMessage');
        const microphoneIcon = document.getElementById('microphoneIcon');
        
        // Show permission message and icon
        permissionMessage.style.display = 'block';
        microphoneIcon.style.display = 'block';
        
        // Explicitly request microphone permission
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        
        // Permission granted, hide the message
        permissionMessage.style.display = 'none';
        
        // Stop the tracks to release the microphone
        stream.getTracks().forEach(track => track.stop());
        
        return true;
    } catch (error) {
        console.error("Microphone permission error:", error);
        const permissionError = document.getElementById('permissionError');
        permissionError.style.display = 'block';
        return false;
    }
}

// Start the voice experience
async function startExperience() {
    try {
        // First request microphone permission
        const permissionGranted = await requestMicrophonePermission();
        
        if (!permissionGranted) {
            // If permission was denied, we can't proceed
            return;
        }
        
        document.getElementById('startButton').style.display = 'none';
        const statusIndicator = document.getElementById('statusIndicator');
        
        // Load the latest app configuration
        const appConfig = getLatestAppConfig();
        
        // Initialize the app engine with the loaded configuration
        const engine = new AppEngine(appConfig, statusIndicator);
        await engine.initialize();
        
        // Welcome message
        await engine.speak("Voice interface activated. I'm listening. You can speak to me now.");
    } catch (error) {
        console.error("Error starting experience:", error);
        document.getElementById('startButton').style.display = 'block';
        alert("There was an error starting the voice experience. Please try again.");
    }
}

// Create the default application configuration
function createDefaultConfig() {
    return {
        version: "1.0.0",
        lastModified: new Date().toISOString(),
        modules: {
            core: {
                name: "Voice Assistant Core",
                description: "Handles the main processing logic for the voice assistant"
            },
            speech: {
                recognitionParams: {
                    continuous: true,
                    interimResults: false
                },
                voiceParams: {
                    rate: 1.0,
                    pitch: 1.0,
                    volume: 1.0
                }
            },
            llm: {
                systemPrompt: "You are a helpful voice assistant with no visual interface. Users can only interact with you through voice commands. You can access and modify your own code. You should be concise in your responses as they will be read aloud. If asked to modify your code or behavior, you can do so."
            },
            storage: {
                versionRetention: 10,  // Number of previous versions to keep
                autoSave: true
            }
        },
        functions: {
            preprocessVoiceInput: `
                function(text) {
                    // Clean up common speech recognition issues
                    return text.trim();
                }
            `,
            formatLLMResponse: `
                function(response) {
                    // Format LLM response for speech
                    return response.trim();
                }
            `,
            handleSystemCommands: `
                function(text) {
                    // Handle special system commands
                    if (text.toLowerCase().includes("restart") || 
                        text.toLowerCase().includes("reboot")) {
                        return { isSystemCommand: true, command: "reboot" };
                    }
                    return { isSystemCommand: false };
                }
            `,
            modifyConfiguration: `
                function(config, modifications) {
                    // Apply modifications to the configuration
                    let newConfig = JSON.parse(JSON.stringify(config));
                    
                    // Apply each modification
                    for (const path in modifications) {
                        const value = modifications[path];
                        const parts = path.split('.');
                        
                        let current = newConfig;
                        for (let i = 0; i < parts.length - 1; i++) {
                            if (!current[parts[i]]) {
                                current[parts[i]] = {};
                            }
                            current = current[parts[i]];
                        }
                        
                        current[parts[parts.length - 1]] = value;
                    }
                    
                    newConfig.version = incrementVersion(config.version);
                    newConfig.lastModified = new Date().toISOString();
                    
                    return newConfig;
                }
            `,
            incrementVersion: `
                function(version) {
                    const parts = version.split('.');
                    parts[2] = (parseInt(parts[2]) + 1).toString();
                    return parts.join('.');
                }
            `,
            parseCodeModification: `
                function(text) {
                    // Extract code modification instructions from LLM response
                    const modificationRegex = /MODIFY_CODE\\s*:\\s*({[\\s\\S]*?})/i;
                    const match = text.match(modificationRegex);
                    
                    if (match && match[1]) {
                        try {
                            return JSON.parse(match[1]);
                        } catch (e) {
                            console.error("Failed to parse code modification:", e);
                            return null;
                        }
                    }
                    return null;
                }
            `
        }
    };
}

// Save app configuration to localStorage with versioning
function saveAppConfig(config) {
    // Save current config as the latest
    localStorage.setItem('voiceApp', JSON.stringify(config));
    
    // Also save as a specific version
    const versionHistory = JSON.parse(localStorage.getItem('voiceAppVersions') || '[]');
    versionHistory.push({
        version: config.version,
        timestamp: new Date().toISOString()
    });
    
    // Keep only the last 10 versions
    if (versionHistory.length > 10) {
        const removedVersion = versionHistory.shift();
        localStorage.removeItem(`voiceApp_${removedVersion.version}`);
    }
    
    // Save version history and specific version
    localStorage.setItem('voiceAppVersions', JSON.stringify(versionHistory));
    localStorage.setItem(`voiceApp_${config.version}`, JSON.stringify(config));
}

// Get the latest app configuration
function getLatestAppConfig() {
    return JSON.parse(localStorage.getItem('voiceApp'));
}

// The main application engine
class AppEngine {
    constructor(config, statusIndicator) {
        this.config = config;
        this.statusIndicator = statusIndicator;
        this.recognition = null;
        this.synthesizer = window.speechSynthesis;
        this.conversationHistory = [];
    }
    
    async initialize() {
        // Initialize speech recognition
        if ('SpeechRecognition' in window || 'webkitSpeechRecognition' in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            this.recognition = new SpeechRecognition();
            this.recognition.continuous = this.config.modules.speech.recognitionParams.continuous;
            this.recognition.interimResults = this.config.modules.speech.recognitionParams.interimResults;
            this.recognition.lang = 'en-US'; // Set language explicitly
            
            this.recognition.onstart = () => {
                console.log("Speech recognition started");
                this.setStatus('listening');
            };
            
            this.recognition.onresult = (event) => {
                const transcript = event.results[event.results.length - 1][0].transcript;
                console.log("Recognized speech:", transcript);
                this.processVoiceInput(transcript);
            };
            
            this.recognition.onend = () => {
                console.log("Speech recognition ended");
                // Restart recognition unless we're speaking
                if (this.statusIndicator.className !== 'speaking') {
                    setTimeout(() => {
                        if (this.recognition) {
                            this.recognition.start();
                        }
                    }, 500);
                }
            };
            
            this.recognition.onerror = (event) => {
                console.error("Speech recognition error:", event.error);
                this.setStatus('');
                
                if (event.error === 'not-allowed' || event.error === 'permission-denied') {
                    // Show permission error message
                    document.getElementById('permissionMessage').style.display = 'block';
                    document.getElementById('permissionError').style.display = 'block';
                    this.speak("I don't have permission to access your microphone. Please check your browser settings.");
                    return;
                }
                
                // Attempt to restart after other errors
                setTimeout(() => {
                    if (this.recognition) {
                        this.recognition.start();
                    }
                }, 1000);
            };
            
            try {
                console.log("Starting speech recognition");
                this.recognition.start();
            } catch (error) {
                console.error("Error starting speech recognition:", error);
                throw new Error("Could not start speech recognition: " + error.message);
            }
        } else {
            throw new Error("Speech recognition not supported in this browser");
        }
    }
    
    async processVoiceInput(text) {
        this.setStatus('processing');
        
        // Apply preprocessing function from config
        const preprocessFunc = new Function('return ' + this.config.functions.preprocessVoiceInput)();
        const processedText = preprocessFunc(text);
        
        // Check for system commands
        const handleSystemCommandsFunc = new Function('return ' + this.config.functions.handleSystemCommands)();
        const systemCommandResult = handleSystemCommandsFunc(processedText);
        
        if (systemCommandResult.isSystemCommand) {
            await this.handleSystemCommand(systemCommandResult.command);
            return;
        }
        
        // Add user input to conversation history
        this.conversationHistory.push({
            role: "user",
            content: processedText
        });
        
        try {
            // Send to LLM
            const response = await this.queryLLM(processedText);
            
            // Check for code modifications
            const parseCodeModificationFunc = new Function('return ' + this.config.functions.parseCodeModification)();
            const modifications = parseCodeModificationFunc(response.content);
            
            if (modifications) {
                await this.applyCodeModifications(modifications);
                // Confirm the modifications
                await this.speak("I've updated my configuration as requested.");
            }
            
            // Format the response for speech
            const formatResponseFunc = new Function('return ' + this.config.functions.formatLLMResponse)();
            const formattedResponse = formatResponseFunc(response.content);
            
            // Speak the response
            await this.speak(formattedResponse);
            
            // Add LLM response to conversation history
            this.conversationHistory.push(response);
            
            // Limit conversation history to last 10 messages
            if (this.conversationHistory.length > 20) {
                this.conversationHistory = this.conversationHistory.slice(-20);
            }
        } catch (error) {
            console.error("Error processing voice input:", error);
            await this.speak("I encountered an error processing your request. Please try again.");
        }
    }
    
    async queryLLM(text) {
        try {
            // Prepare messages for LLM including system prompt and conversation history
            const messages = [
                {
                    role: "system",
                    content: this.config.modules.llm.systemPrompt + 
                             "\n\nYour current configuration: " + 
                             JSON.stringify(this.config, null, 2) +
                             "\n\nIf you need to modify your configuration, respond with 'MODIFY_CODE: {\"path.to.property\": newValue}'"
                }
            ];
            
            // Add conversation history
            messages.push(...this.conversationHistory.slice(-8));
            
            // Query the LLM
            const completion = await websim.chat.completions.create({
                messages: messages
            });
            
            return completion;
        } catch (error) {
            console.error("Error querying LLM:", error);
            throw error;
        }
    }
    
    async speak(text) {
        return new Promise((resolve, reject) => {
            this.setStatus('speaking');
            
            // Stop any ongoing recognition
            if (this.recognition) {
                try {
                    this.recognition.stop();
                } catch (e) {
                    console.warn("Error stopping recognition:", e);
                }
            }
            
            // Create and configure utterance
            const utterance = new SpeechSynthesisUtterance(text);
            utterance.rate = this.config.modules.speech.voiceParams.rate;
            utterance.pitch = this.config.modules.speech.voiceParams.pitch;
            utterance.volume = this.config.modules.speech.voiceParams.volume;
            
            utterance.onend = () => {
                console.log("Finished speaking");
                this.setStatus('');
                // Restart recognition after speaking
                if (this.recognition) {
                    setTimeout(() => {
                        try {
                            this.recognition.start();
                        } catch (e) {
                            console.warn("Error restarting recognition:", e);
                        }
                    }, 100);
                }
                resolve();
            };
            
            utterance.onerror = (event) => {
                console.error("Speech synthesis error:", event);
                this.setStatus('');
                // Restart recognition even after error
                if (this.recognition) {
                    setTimeout(() => {
                        try {
                            this.recognition.start();
                        } catch (e) {
                            console.warn("Error restarting recognition:", e);
                        }
                    }, 100);
                }
                reject(event);
            };
            
            this.synthesizer.speak(utterance);
        });
    }
    
    async applyCodeModifications(modifications) {
        try {
            // Apply modifications to the config
            const modifyConfigurationFunc = new Function('return ' + this.config.functions.modifyConfiguration)();
            const newConfig = modifyConfigurationFunc(this.config, modifications);
            
            // Save the new configuration
            saveAppConfig(newConfig);
            
            // Update current config
            this.config = newConfig;
            
            return true;
        } catch (error) {
            console.error("Error applying code modifications:", error);
            return false;
        }
    }
    
    async handleSystemCommand(command) {
        switch (command) {
            case 'reboot':
                await this.speak("Rebooting the system. Please wait.");
                setTimeout(() => {
                    window.location.reload();
                }, 1000);
                break;
                
            // Add more system commands as needed
                
            default:
                await this.speak("Unknown system command: " + command);
        }
    }
    
    setStatus(status) {
        if (this.statusIndicator) {
            this.statusIndicator.className = status;
        }
    }
    
    shutdown() {
        if (this.recognition) {
            this.recognition.stop();
            this.recognition = null;
        }
        
        if (this.synthesizer && this.synthesizer.speaking) {
            this.synthesizer.cancel();
        }
    }
}