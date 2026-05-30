from pydantic import BaseModel
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import win32com.client
from groq import Groq
from datetime import datetime
import os
from dotenv import load_dotenv
from supabase import create_client, Client

load_dotenv(dotenv_path="secrets.env")

app = FastAPI(
    title="Executive Inbox Triage API",
    description="Python backend replacing the Node.js Express bridge natively"
)

class TriageSettings(BaseModel):
    limit: int = 10
    high_rule: str
    medium_rule: str
    low_rule: str

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  
    allow_credentials=True,
    allow_methods=["*"],  
    allow_headers=["*"],  
)

GROQ_API_KEY = os.environ.get("GROQ_API_KEY")
client = Groq(api_key=GROQ_API_KEY)

SUPABASE_URL = os.environ.get("SUPABASE_PROJECT_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_ANON_KEY")
supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)

OL_FOLDER_INBOX = 6  # 6 maps directly to inbox


def get_unread_emails(max_emails: int):
    try:

        outlook = win32com.client.Dispatch("Outlook.Application").GetNamespace("MAPI")

        inbox = outlook.GetDefaultFolder(OL_FOLDER_INBOX)  

        messages = inbox.Items
     
        messages.Sort("[ReceivedTime]", True)
    except Exception as e:
   
        raise HTTPException(
            status_code=500, 
            detail=f"Failed to connect to local Outlook instance: {str(e)}. Please ensure Outlook is running."
        )

    unread_list = []
    count = 0
    
    for msg in messages:
        if count >= max_emails:
            break
        try:

            if msg.UnRead:
                unread_list.append({
                    "sender": msg.SenderName,
                    "subject": msg.Subject,
                    "received": str(msg.ReceivedTime),
                    "body": msg.Body[:1000]  
                })
                count += 1
        except Exception:
            
            continue
            
    return unread_list

 ## Pull rules from Supabase
@app.get("/api/settings")
async def get_settings():
    try:
        response = supabase.table("triage_settings").select("*").eq("id", 1).execute()
        if response.data:
            return response.data[0]
        raise HTTPException(status_code=404, detail="Settings row not found in Supabase")
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Supabase Fetch Failed: {str(e)}")


@app.post("/api/emails") 
async def triage_emails(settings: TriageSettings):
    
    try:
        supabase.table("triage_settings").upsert({
            "id": 1,
            "high_rule": settings.high_rule,
            "medium_rule": settings.medium_rule,
            "low_rule": settings.low_rule,
            "limit_count": settings.limit
        }).execute()
    except Exception as db_err:
        # Log the database failure in terminal but let the API run so your triage doesn't crash
        print(f"Warning: Failed to save updated rules to Supabase: {str(db_err)}")
    

    emails = get_unread_emails(max_emails=settings.limit)
    
    if not emails:
        return {
            "emails": [],
            "summary": "No unread emails found!"
        }

    email_corpus = ""
    for idx, email in enumerate(emails, 1):
        email_corpus += f"\n--- EMAIL #{idx} ---\nFrom: {email['sender']}\nSubject: {email['subject']}\nContent: {email['body']}\n"


    prompt = """You are an elite assistant backend service. Review these unread emails and output a raw JSON array containing all processed emails. Do not include any markdown formatting, markdown code blocks, or conversational text. Output ONLY the valid JSON array.
    For each email object in the array, strictly use this schema:
    {
    "sender": "String (Name or Email)",
    "subject": "a short summary of the email content",
    "priority": "String (Only use: 'HIGH', 'MEDIUM', or 'LOW')",
    "deadline": "When is the deadline? as accurate as possible",
    "action_item": "String (Clear, actionable task for the user)"
    }

    Categorization Rules (Enforce these strictly based on user specifications):
        - HIGH: {settings.high_rule}
        - MEDIUM: {settings.medium_rule}
        - LOW: {settings.low_rule}"""

    try:
        completion = client.chat.completions.create(
            model="llama-3.1-8b-instant",
            messages=[
                {"role": "system", "content": prompt},
                {"role": "user", "content": f"Here are the emails:\n\n{email_corpus}"}
            ],
            temperature=0.2, 
        )
        

        return {
            "emails": emails,
            "summary": completion.choices[0].message.content
        }
        
    except Exception as e:
  
        raise HTTPException(status_code=500, detail=f"Groq API Processing Failed: {str(e)}")
