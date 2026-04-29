const TelegramBot = require('node-telegram-bot-api');
const axios = require('axios');

const token = "8566099889:AAHVp-t1MeGiZ_V_J-Up-R2fhWcBeA19j9k"; // change this
const API_URL = "https://worldofsmm.com/api/v2";
const API_KEY = "362b8511d2c66f2d31a301bb8c73eea2"; // change this

const ADMIN_ID = 5556095003;
const UPI_ID = "8683091559@kotak811";

const bot = new TelegramBot(token, { polling: true });

/* ---------- DATA ---------- */
let users = {};
let balance = {};
let usedUTR = new Set();

/* ---------- MENU ---------- */
function menu() {
    return {
        reply_markup: {
            keyboard: [
                ["🛒 Order"],
                ["💰 Balance", "➕ Add Money"],
                ["📞 Support"]
            ],
            resize_keyboard: true
        }
    };
}

/* ---------- START ---------- */
bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;

    if (!users[chatId]) users[chatId] = { step: "none" };

    bot.sendMessage(chatId,
`🚀 Welcome

🆔 USER${chatId}
💰 Balance: ₹${balance[chatId] || 0}

📌 Steps:
1. Add Money
2. Order
3. Done 🚀`, menu());
});

/* ---------- BALANCE COMMAND ---------- */
bot.onText(/\/balance/, (msg) => {
    const id = msg.chat.id;
    bot.sendMessage(id, `💰 Balance: ₹${balance[id] || 0}`);
});

/* ---------- MAIN HANDLER ---------- */
bot.on('message', async (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text;

    if (!text) return;

    if (!users[chatId]) users[chatId] = {};
    let user = users[chatId];

    /* ---- BUTTONS ---- */

    if (text === "💰 Balance") {
        return bot.sendMessage(chatId, `💰 Balance: ₹${balance[chatId] || 0}`);
    }

    if (text === "📞 Support") {
        return bot.sendMessage(chatId, "📞 Contact Admin");
    }

    if (text === "➕ Add Money") {
        user.step = "amount";
        return bot.sendMessage(chatId, "💵 Amount enter karo (min 10)");
    }

    if (text === "🛒 Order") {
        user.step = "service";
        return bot.sendMessage(chatId,
`Select Service:

1️⃣ Followers - ₹0.12
2️⃣ Likes - ₹0.04
3️⃣ Views - ₹0.002`);
    }

    /* ---- ADD MONEY FLOW ---- */

    if (user.step === "amount") {
        user.amount = Number(text);

        if (!user.amount || user.amount < 10) {
            return bot.sendMessage(chatId, "❌ Minimum ₹10");
        }

        user.step = "utr";

        return bot.sendMessage(chatId,
`💳 PAYMENT

Pay here:
upi://pay?pa=${UPI_ID}&pn=SMM&am=${user.amount}

👉 Payment ke baad UTR bhejo`);
    }

    if (user.step === "utr") {
        if (usedUTR.has(text)) {
            return bot.sendMessage(chatId, "❌ UTR already used");
        }

        user.utr = text;
        usedUTR.add(text);

        bot.sendMessage(ADMIN_ID,
`📥 PAYMENT REQUEST

👤 ${chatId}
💰 ₹${user.amount}
🆔 UTR: ${user.utr}

/approve ${chatId} ${user.amount}
/reject ${chatId}`);

        user.step = "done";

        return bot.sendMessage(chatId, "⏳ Waiting for approval");
    }

    /* ---- ORDER FLOW ---- */

    if (user.step === "service") {
        if (text == "1") user.service = 6387;
        if (text == "2") user.service = 3100;
        if (text == "3") user.service = 6288;

        if (!user.service) return;

        user.step = "qty";
        return bot.sendMessage(chatId, "📦 Quantity (min 50)");
    }

    if (user.step === "qty") {
        user.qty = Number(text);

        if (!user.qty || user.qty < 50) {
            return bot.sendMessage(chatId, "❌ Minimum order 50");
        }

        user.step = "link";
        return bot.sendMessage(chatId, "🔗 Link bhejo");
    }

    if (user.step === "link") {
        user.link = text;
        return placeOrder(chatId);
    }

    /* ---- ADMIN QUICK ADD ---- */
    if (chatId == ADMIN_ID && text.includes(" ")) {
        let [id, amt] = text.split(" ");
        id = Number(id);
        amt = Number(amt);

        if (!balance[id]) balance[id] = 0;

        balance[id] += amt;

        bot.sendMessage(id, `💰 ₹${amt} added`);
        bot.sendMessage(chatId, "✅ Done");
    }
});

/* ---------- ADMIN ---------- */

bot.onText(/\/approve (\d+) (\d+)/, (msg, match) => {
    if (msg.chat.id != ADMIN_ID) return;

    let id = Number(match[1]);
    let amt = Number(match[2]);

    if (!balance[id]) balance[id] = 0;

    balance[id] += amt;

    bot.sendMessage(id,
`✅ Payment Approved

💰 Added: ₹${amt}
💰 Total: ₹${balance[id]}`);

    bot.sendMessage(msg.chat.id, "✅ Approved");
});

bot.onText(/\/reject (\d+)/, (msg, match) => {
    if (msg.chat.id != ADMIN_ID) return;

    bot.sendMessage(Number(match[1]), "❌ Payment Rejected");
});

/* ---------- ORDER ---------- */

async function placeOrder(chatId) {
    try {
        let user = users[chatId];
        let bal = balance[chatId] || 0;

        const price = {
            6387: 0.12,
            3100: 0.04,
            6288: 0.002
        };

        let total = user.qty * price[user.service];

        if (bal < total) {
            return bot.sendMessage(chatId,
`❌ Low Balance

Need ₹${total}
👉 Add money first`);
        }

        let res = await axios.post(API_URL, {
            key: API_KEY,
            action: "add",
            service: user.service,
            link: user.link,
            quantity: user.qty
        });

        let orderId = res.data.order || res.data.id;

        balance[chatId] -= total;

        bot.sendMessage(chatId,
`🎉 Order Success

🆔 ${orderId}
💰 ₹${total}`);

        bot.sendMessage(ADMIN_ID,
`📦 NEW ORDER

👤 ${chatId}
💰 ₹${total}
🆔 ${orderId}`);

        user.step = "done";

    } catch (e) {
        bot.sendMessage(chatId, "❌ Order Failed");
    }
}
