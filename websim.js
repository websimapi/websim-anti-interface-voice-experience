// WebSim - A simulated Web API for language model-powered applications

class WebSim {
    constructor() {
        this.chat = {
            completions: {
                create: async ({ messages }) => {
                    try {
                        // This is a simulation of how the chat completions API would work
                        console.log("WebSim: Processing chat completion request", messages);
                        
                        // Get the last user message for context
                        const lastUserMessage = messages.find(m => m.role === 'user');
                        
                        // Return a simulated response
                        return {
                            role: "assistant",
                            content: await this.simulateLLMResponse(messages),
                            id: "sim-" + Date.now(),
                            created: Date.now()
                        };
                    } catch (error) {
                        console.error("WebSim error:", error);
                        throw error;
                    }
                }
            }
        };
        
        this.imageGen = async ({ prompt, aspect_ratio, width, height, seed }) => {
            console.log("WebSim: Image generation request", { prompt, aspect_ratio, width, height, seed });
            
            // Generate a placeholder image URL
            return {
                url: `https://placehold.co/${width || 512}x${height || 512}/png?text=${encodeURIComponent(prompt.slice(0, 20))}`
            };
        };
    }
    
    async simulateLLMResponse(messages) {
        // This is a simple simulation of how the language model would respond
        const lastUserMessage = messages.find(m => m.role === 'user')?.content || "";
        const systemMessage = messages.find(m => m.role === 'system')?.content || "";
        
        // Simple rule-based responses for demonstration
        if (lastUserMessage.toLowerCase().includes("hello") || 
            lastUserMessage.toLowerCase().includes("hi")) {
            return "Hello! How can I assist you today?";
        }
        
        if (lastUserMessage.toLowerCase().includes("name")) {
            return "I'm your voice assistant. I don't have a specific name, but you can call me whatever you'd like.";
        }
        
        if (lastUserMessage.toLowerCase().includes("help")) {
            return "I can help you with information, answer questions, or modify my own behavior based on your needs. Just let me know what you'd like me to do.";
        }
        
        if (lastUserMessage.toLowerCase().includes("modify") || 
            lastUserMessage.toLowerCase().includes("change") || 
            lastUserMessage.toLowerCase().includes("update")) {
            
            if (lastUserMessage.toLowerCase().includes("speed") || 
                lastUserMessage.toLowerCase().includes("rate")) {
                return "MODIFY_CODE: {\"modules.speech.voiceParams.rate\": 1.2}\n\nI've increased my speaking rate to be a bit faster.";
            }
            
            if (lastUserMessage.toLowerCase().includes("pitch")) {
                return "MODIFY_CODE: {\"modules.speech.voiceParams.pitch\": 1.1}\n\nI've adjusted my speaking pitch as requested.";
            }
            
            if (lastUserMessage.toLowerCase().includes("volume")) {
                return "MODIFY_CODE: {\"modules.speech.voiceParams.volume\": 1.0}\n\nI've adjusted my speaking volume as requested.";
            }
            
            return "I understand you want to modify my behavior. Can you specify what aspect you'd like to change? For example, you could ask me to change my speaking rate, pitch, or volume.";
        }
        
        // Default response
        return "I heard what you said. This is a simulated response as I'm currently running in demo mode without a connection to a real language model.";
    }
}

export const chat = new WebSim().chat;
export const imageGen = (params) => new WebSim().imageGen(params);

