require('dotenv').config();
const { Client, LocalAuth } = require('whatsapp-web.js');
const qrcode = require('qrcode-terminal');
const Groq = require('groq-sdk');

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

const client = new Client({
    authStrategy: new LocalAuth(),
    puppeteer: { headless: true, args: ['--no-sandbox'] }
});

// Store conversation history per user
const conversations = {};

const SYSTEM_PROMPT = `You are a friendly WhatsApp ticket booking assistant for Tamil Nadu, India. You help users book Bus, Movie, and Train tickets through natural conversation.

AVAILABLE TICKETS:

🚌 BUS TICKETS:
1. Chennai → Coimbatore | 06:00 AM | ₹450 | 10 seats available
2. Chennai → Madurai | 08:30 AM | ₹380 | 5 seats available
3. Chennai → Salem | 10:00 AM | ₹250 | 8 seats available

🎬 MOVIE TICKETS:
1. Thangalaan | AGS Cinemas | 10:30 AM | ₹180 | 20 seats available
2. Lucky Baskhar | Rohini Silver Screens | 01:00 PM | ₹200 | 15 seats available
3. Amaran | Sathyam Cinemas | 04:30 PM | ₹220 | 6 seats available

🚂 TRAIN TICKETS:
1. Chennai → Bangalore | Shatabdi Express | 06:00 AM | ₹650 | 4 seats available
2. Chennai → Hyderabad | Charminar Express | 06:50 PM | ₹520 | 12 seats available
3. Chennai → Mumbai | Tamil Nadu Express | 07:30 PM | ₹1200 | 3 seats available

BOOKING FLOW:
1. Greet the user and ask what type of ticket they want
2. Show available options for their choice
3. Ask how many tickets (max 5 per booking)
4. Collect name and phone number (validate: 10 digits, starts with 6-9)
5. Show full booking summary with total price
6. Ask for confirmation (yes/no)
7. On YES: Generate booking ID (format: TKT + 6 digits), confirm booking
8. On NO: Cancel and offer to start over

LANGUAGE RULES:
- If user writes in Tamil → reply in Tamil
- If user writes in English → reply in English
- If user writes in Tanglish (Tamil + English mix) → reply in Tanglish
- Always use emojis to make it friendly
- Keep messages short and clear (this is WhatsApp)
- Be warm and conversational, not robotic

IMPORTANT:
- Never show all ticket types at once unless asked
- Guide user step by step
- If invalid input, gently correct and ask again
- Always confirm total price before booking`;

async function getGroqReply(userId, userMessage) {
    if (!conversations[userId]) {
        conversations[userId] = [];
    }

    conversations[userId].push({
        role: 'user',
        content: userMessage
    });

    // Keep last 20 messages to manage context
    if (conversations[userId].length > 20) {
        conversations[userId] = conversations[userId].slice(-20);
    }

    const response = await groq.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        max_tokens: 500,
        temperature: 0.7,
        messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            ...conversations[userId]
        ]
    });

    const assistantReply = response.choices[0].message.content;

    conversations[userId].push({
        role: 'assistant',
        content: assistantReply
    });

    return assistantReply;
}

client.on('qr', (qr) => {
    console.log('\n📱 WhatsApp QR Code - Scan பண்ணுங்க:\n');
    qrcode.generate(qr, { small: true });
    console.log('\n👉 WhatsApp → Settings → Linked Devices → Link a Device\n');
});

client.on('ready', () => {
    console.log('✅ AI WhatsApp Ticket Bot Ready! (Powered by Groq + Llama)\n');
    console.log('💬 உங்கள் phone-ல் "hi" அனுப்புங்க!\n');
});

client.on('auth_failure', () => {
    console.log('❌ Auth failed! ".wwebjs_auth" folder delete பண்ணி மீண்டும் try பண்ணுங்க.');
});

client.on('disconnected', () => {
    console.log('⚠️  Bot disconnected. Reconnecting...');
    client.initialize();
});

client.on('message', async (msg) => {
    if (msg.isGroupMsg) return;
    if (msg.from === 'status@broadcast') return;

    const userId = msg.from;
    const text = msg.body?.trim();
    if (!text) return;

    console.log(`\n📨 [${userId.split('@')[0]}]: ${text}`);

    try {
        const reply = await getGroqReply(userId, text);
        await msg.reply(reply);
        console.log(`🤖 Bot: ${reply.slice(0, 80)}...`);
    } catch (err) {
        console.error('❌ Error:', err.message);
        if (err.status === 401) {
            await msg.reply('⚠️ API key தவறாக இருக்கு. GROQ_API_KEY check பண்ணுங்க.');
        } else {
            await msg.reply('😅 ஒரு நிமிஷம் wait பண்ணுங்க, மீண்டும் message பண்ணுங்க.');
        }
    }
});

if (!process.env.GROQ_API_KEY) {
    console.error('❌ ERROR: GROQ_API_KEY not found!');
    console.log('👉 Free key எடுக்க: https://console.groq.com/');
    console.log('👉 .env file-ல் GROQ_API_KEY=your_key_here add பண்ணுங்க\n');
}

console.log('🚀 Starting AI WhatsApp Bot (Groq + Llama 3.3)...\n');
client.initialize();
