
import { json } from '@sveltejs/kit';
import { GEMINI_API_KEY } from '$env/static/private';
import { GoogleGenAI } from '@google/genai';
import type { RequestHandler } from './$types';

const MAX_IMAGE_SIZE = 5 * 1024 * 1024;
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const ai = new GoogleGenAI({ apiKey: GEMINI_API_KEY });

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNutritionValue(value: unknown): value is number | null {
  return (
    value === null ||
    (typeof value === 'number' && Number.isFinite(value) && value >= 0)
  );
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .filter((item): item is string => typeof item === 'string')
    .slice(0, 8)
    .map((item) => item.slice(0, 300));
}

export const POST: RequestHandler = async ({ request }) => {
  try {
    if (!GEMINI_API_KEY) {
      console.error('GEMINI_API_KEY is not configured.');
      return json(
        { error: 'The meal analysis service is not configured yet.' },
        { status: 500 }
      );
    }

    const form = await request.formData();
    const image = form.get('image');
    const mealNameValue = form.get('mealName');

    if (!(image instanceof File)) {
      return json({ error: 'Please upload a meal photo.' }, { status: 400 });
    }

    if (!ALLOWED_TYPES.includes(image.type)) {
      return json(
        { error: 'Upload a JPEG, PNG, or WebP image.' },
        { status: 400 }
      );
    }

    if (image.size === 0 || image.size > MAX_IMAGE_SIZE) {
      return json(
        { error: 'Your image must be larger than 0 bytes and no more than 5 MB.' },
        { status: 400 }
      );
    }

    const mealName =
      typeof mealNameValue === 'string'
        ? mealNameValue.trim().slice(0, 150)
        : '';

    const prompt = `
You are a food identification and nutrition estimation assistant specializing
in Nigerian and Ivorian cuisine, while also recognizing other foods.

${mealName ? `The user's optional description of the meal is: "${mealName}". Treat it as a clue, not guaranteed truth.` : ''}

Identify the visible meal and estimate the nutrition of the visible serving.
Consider local dishes, ingredients, cooking methods, sauces, and accompaniments.
Do not assume exact portion weight or hidden oil quantities from an image alone.
Use realistic estimates and explicitly describe your serving assumptions.

Return only a valid JSON object with this structure:
{
  "recognizedFood": true,
  "dishName": "Name of the dish",
  "description": "Brief description",
  "servingDescription": "Estimated serving size and assumptions",
  "nutrition": {
    "calories": 650,
    "protein": 25,
    "carbs": 80,
    "fat": 22
  },
  "confidence": "medium",
  "uncertainties": ["The quantity of cooking oil is unknown"],
  "alternatives": []
}

Rules:
- calories are estimated kilocalories (kcal).
- protein, carbs, and fat are estimated grams.
- Nutrition values must be non-negative numbers or null.
- confidence must be "low", "medium", or "high".
- uncertainties and alternatives must be arrays of short strings.
- Do not claim image-based estimates are exact measurements.
- If no recognizable food is visible, set recognizedFood to false,
  set dishName to "Unrecognized food", explain the issue briefly,
  and set all four nutrition values to null.
- Do not invent nutrition values when the food cannot be identified.
- Do not provide a medical diagnosis or medical advice.
`;

    const imageBase64 = Buffer.from(await image.arrayBuffer()).toString('base64');

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: [
        {
          role: 'user',
          parts: [
            { text: prompt },
            {
              inlineData: {
                mimeType: image.type,
                data: imageBase64
              }
            }
          ]
        }
      ],
      config: {
        responseMimeType: 'application/json',
        temperature: 0.2
      }
    });

    if (!response.text) {
      throw new Error('Gemini returned an empty response.');
    }

    const parsed: unknown = JSON.parse(response.text);

    if (
      !isRecord(parsed) ||
      typeof parsed.recognizedFood !== 'boolean' ||
      typeof parsed.dishName !== 'string' ||
      typeof parsed.description !== 'string' ||
      typeof parsed.servingDescription !== 'string' ||
      !isRecord(parsed.nutrition) ||
      !['low', 'medium', 'high'].includes(String(parsed.confidence))
    ) {
      throw new Error('Gemini returned an unexpected response structure.');
    }

    const nutrition = parsed.nutrition;

    if (
      !isNutritionValue(nutrition.calories) ||
      !isNutritionValue(nutrition.protein) ||
      !isNutritionValue(nutrition.carbs) ||
      !isNutritionValue(nutrition.fat)
    ) {
      throw new Error('Gemini returned invalid nutrition values.');
    }

    if (
      parsed.recognizedFood &&
      (
        nutrition.calories === null ||
        nutrition.protein === null ||
        nutrition.carbs === null ||
        nutrition.fat === null
      )
    ) {
      throw new Error('Gemini omitted nutrition values for an identified meal.');
    }

    const result = {
      recognizedFood: parsed.recognizedFood,
      dishName: parsed.dishName.slice(0, 150),
      description: parsed.description.slice(0, 500),
      servingDescription: parsed.servingDescription.slice(0, 500),
      nutrition: {
        calories: nutrition.calories,
        protein: nutrition.protein,
        carbs: nutrition.carbs,
        fat: nutrition.fat
      },
      confidence: parsed.confidence as 'low' | 'medium' | 'high',
      uncertainties: stringArray(parsed.uncertainties),
      alternatives: stringArray(parsed.alternatives)
    };

    return json(result);
  } catch (error) {
    console.error(
      'Meal analysis failed:',
      error instanceof Error ? error.message : 'Unknown error'
    );

    return json(
      { error: 'We could not analyze this meal. Please try again.' },
      { status: 500 }
    );
  }
};
