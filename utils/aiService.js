import dotenv from 'dotenv';
dotenv.config();

const API_KEY = process.env.GEMINI_API_KEY;
const API_URL = 'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent';


const callGeminiAPI = async (prompt) => {
  try {
    const response = await fetch(`${API_URL}?key=${API_KEY}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        contents: [{
          parts: [{
            text: prompt
          }]
        }]
      })
    });

    if (!response.ok) {
      const errorData = await response.json();
      
      // Handle rate limit specifically
      if (response.status === 429) {
        throw new Error('API rate limit exceeded. Please wait a moment and try again.');
      }
      
      throw new Error(JSON.stringify(errorData));
    }

    const data = await response.json();
    const text = data.candidates[0].content.parts[0].text;
    return text;
  } catch (error) {
    console.error('❌ Gemini API Error:', error.message);
    throw error;
  }
};

// Generate task breakdown (subtasks)
export const generateSubtasks = async (taskTitle, taskDescription) => {
  try {
    console.log('🤖 Generating subtasks for:', taskTitle);
    
    const prompt = `You are a project management assistant. Given a task, break it down into 3-5 actionable subtasks.

Task Title: ${taskTitle}
Task Description: ${taskDescription || 'No description provided'}

Generate 3-5 specific, actionable subtasks. Return ONLY a JSON array of strings, nothing else.

Example format:
["Subtask 1", "Subtask 2", "Subtask 3"]`;

    const text = await callGeminiAPI(prompt);
    console.log('✅ AI Response:', text);
    
    // Clean and parse JSON
    const cleanText = text.replace(/```json|```/g, '').trim();
    const subtasks = JSON.parse(cleanText);
    
    return {
      success: true,
      subtasks,
    };
  } catch (error) {
    console.error('❌ AI Subtask Generation Error:', error.message);
    return {
      success: false,
      error: error.message || 'Failed to generate subtasks',
    };
  }
};

// Suggest task priority
export const suggestPriority = async (taskTitle, taskDescription, dueDate) => {
  try {
    console.log('🤖 Suggesting priority for:', taskTitle);
    
    const prompt = `You are a task management assistant. Analyze this task and suggest a priority level.

Task Title: ${taskTitle}
Task Description: ${taskDescription || 'No description provided'}
Due Date: ${dueDate || 'No due date'}

Consider:
- Urgency keywords (urgent, asap, critical, important)
- Due date proximity
- Impact words (blocking, dependent, crucial)

Return ONLY a JSON object with this exact format, nothing else:
{
  "priority": "low|medium|high|urgent",
  "reason": "brief explanation",
  "confidence": 0.85
}`;

    const text = await callGeminiAPI(prompt);
    console.log('✅ AI Response:', text);
    
    // Clean and parse JSON
    const cleanText = text.replace(/```json|```/g, '').trim();
    const suggestion = JSON.parse(cleanText);
    
    return {
      success: true,
      ...suggestion,
    };
  } catch (error) {
    console.error('❌ AI Priority Suggestion Error:', error.message);
    return {
      success: false,
      error: error.message || 'Failed to suggest priority',
    };
  }
};

// Auto-generate task tags
export const suggestTags = async (taskTitle, taskDescription, existingTags = []) => {
  try {
    console.log('🤖 Suggesting tags for:', taskTitle);
    
    const prompt = `You are a task categorization assistant. Suggest 2-4 relevant tags for this task.

Task Title: ${taskTitle}
Task Description: ${taskDescription || 'No description provided'}

${existingTags.length > 0 ? `Existing workspace tags: ${existingTags.join(', ')}` : ''}

Generate 2-4 short, relevant tags (1-2 words each). Return ONLY a JSON array of strings, nothing else.

Example format:
["bug", "frontend", "urgent"]`;

    const text = await callGeminiAPI(prompt);
    console.log('✅ AI Response:', text);
    
    // Clean and parse JSON
    const cleanText = text.replace(/```json|```/g, '').trim();
    const tags = JSON.parse(cleanText);
    
    return {
      success: true,
      tags,
    };
  } catch (error) {
    console.error('❌ AI Tag Suggestion Error:', error.message);
    return {
      success: false,
      error: error.message || 'Failed to suggest tags',
    };
  }
};

// Estimate task completion time
export const estimateCompletionTime = async (taskTitle, taskDescription, subtaskCount = 0) => {
  try {
    console.log('🤖 Estimating time for:', taskTitle);
    
    const prompt = `You are a time estimation assistant. Estimate how many hours this task will take.

Task Title: ${taskTitle}
Task Description: ${taskDescription || 'No description provided'}
Number of Subtasks: ${subtaskCount}

Return ONLY a JSON object with this exact format, nothing else:
{
  "estimated_hours": 2.5,
  "reason": "brief explanation"
}`;

    const text = await callGeminiAPI(prompt);
    console.log('✅ AI Response:', text);
    
    // Clean and parse JSON
    const cleanText = text.replace(/```json|```/g, '').trim();
    const estimation = JSON.parse(cleanText);
    
    return {
      success: true,
      ...estimation,
    };
  } catch (error) {
    console.error('❌ AI Time Estimation Error:', error.message);
    return {
      success: false,
      error: error.message || 'Failed to estimate time',
    };
  }
};

// Smart task summary
export const summarizeTask = async (taskTitle, taskDescription, comments = []) => {
  try {
    console.log('🤖 Summarizing task:', taskTitle);
    
    const commentsText = comments.length > 0 
      ? `Recent comments:\n${comments.map(c => `- ${c.content}`).join('\n')}` 
      : 'No comments yet';

    const prompt = `You are a task summarization assistant. Create a concise 1-2 sentence summary of this task.

Task Title: ${taskTitle}
Task Description: ${taskDescription || 'No description provided'}
${commentsText}

Return ONLY a plain text summary (no JSON, no formatting), 1-2 sentences maximum.`;

    const summary = await callGeminiAPI(prompt);
    console.log('✅ AI Response:', summary);
    
    return {
      success: true,
      summary: summary.trim(),
    };
  } catch (error) {
    console.error('❌ AI Summary Error:', error.message);
    return {
      success: false,
      error: error.message || 'Failed to summarize task',
    };
  }
};

// Natural language task parsing
export const parseNaturalLanguageTask = async (naturalLanguageInput) => {
  try {
    console.log('🤖 Parsing natural language:', naturalLanguageInput);
    
    const prompt = `You are a task parsing assistant. Extract structured task information from natural language.

User input: "${naturalLanguageInput}"

Extract:
- title (main task)
- priority (if mentioned: low/medium/high/urgent, default: medium)
- due_date (if mentioned, format: YYYY-MM-DD, or null)
- tags (any relevant keywords)

Return ONLY a JSON object with this exact format, nothing else:
{
  "title": "task title",
  "priority": "medium",
  "due_date": null,
  "tags": ["tag1", "tag2"]
}`;

    const text = await callGeminiAPI(prompt);
    console.log('✅ AI Response:', text);
    
    // Clean and parse JSON
    const cleanText = text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleanText);
    
    return {
      success: true,
      ...parsed,
    };
  } catch (error) {
    console.error('❌ AI Parsing Error:', error.message);
    return {
      success: false,
      error: error.message || 'Failed to parse natural language',
    };
  }
};