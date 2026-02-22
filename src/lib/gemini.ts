import { GoogleGenerativeAI } from "@google/generative-ai";

const apiKey = import.meta.env.VITE_GEMINI_API_KEY;
const genAI = new GoogleGenerativeAI(apiKey);

/**
 * Generate a clue for a set of Turkish words using Gemini AI
 */
export async function generateAIClue(words: string[]): Promise<string> {
  try {
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    
    const prompt = `You are a Turkish Codenames game expert. Generate a single-word clue in Turkish for this group of words: ${words.join(", ")}. 
    
    Rules:
    - Response must be one Turkish word only (no explanation, no punctuation)
    - The clue should connect all the words in some way (semantic, thematic, etc.)
    - Cannot use any of the words given
    
    Respond with only the single word clue:`;
    
    const result = await model.generateContent(prompt);
    const responseText = result.response.text().trim();
    return responseText;
  } catch (error) {
    console.error("Error generating AI clue:", error);
    throw error;
  }
}

/**
 * Generate strategy hints for guessers
 */
export async function generateAIHints(words: string[]): Promise<string> {
  try {
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    
    const prompt = `You are a Turkish Codenames game strategist. Provide brief, strategic hints for guessing these words in Turkish: ${words.join(", ")}
    
    Format your response as 3-5 short, tactical tips (one per line) that would help a team guess these words correctly.`;
    
    const result = await model.generateContent(prompt);
    return result.response.text();
  } catch (error) {
    console.error("Error generating AI hints:", error);
    throw error;
  }
}

/**
 * Analyze word connections and provide game insights
 */
export async function analyzeWordConnections(words: string[]): Promise<string> {
  try {
    const model = genAI.getGenerativeModel({ model: "gemini-1.5-flash" });
    
    const prompt = `Analyze these Turkish words and identify their potential connections in a Codenames game: ${words.join(", ")}
    
    Provide insights about:
    1. Semantic connections
    2. Potential themes or categories
    3. Warning traps (words that could be confused)`;
    
    const result = await model.generateContent(prompt);
    return result.response.text();
  } catch (error) {
    console.error("Error analyzing word connections:", error);
    throw error;
  }
}
