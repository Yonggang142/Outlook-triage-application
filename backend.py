from pydantic import BaseModel
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
import win32com.client
from groq import Groq
from datetime import datetime
import os
from dotenv import load_dotenv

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

@app.post("/api/emails") 
async def triage_emails(settings: TriageSettings):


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
