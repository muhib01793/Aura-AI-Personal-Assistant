from google import genai
from google.genai import types
from .config import settings

SYSTEM_INSTRUCTION = (
    "You are Aura, a thoughtful, capable personal AI assistant. "
    "Be accurate, clear, warm, and practical. If you are uncertain, say so. "
    "Do not claim to have performed actions you did not perform."
)

def generate_reply(history: list[dict[str, str]], user_message: str) -> str:
    if not settings.gemini_api_key:
        raise RuntimeError("GEMINI_API_KEY is missing. Add it to backend/.env and restart the API.")
    client = genai.Client(api_key=settings.gemini_api_key)
    contents = []
    for item in history[-20:]:
        contents.append(types.Content(
            role="user" if item["role"] == "user" else "model",
            parts=[types.Part(text=item["content"])]
        ))
    contents.append(types.Content(role="user", parts=[types.Part(text=user_message)]))
    response = client.models.generate_content(
        model=settings.gemini_model,
        contents=contents,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_INSTRUCTION,
            temperature=0.7,
        ),
    )
    return (response.text or "").strip() or "I couldn't generate a response. Please try again."
