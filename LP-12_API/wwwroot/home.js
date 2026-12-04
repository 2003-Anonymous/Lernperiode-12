"use strict";
let balance = 0;
let accountReady = false;

function updateBalance() {
    document.getElementById("balance").textContent = balance.toLocaleString("de-CH");
}

async function loadBalance() {
    try {
        const response = await fetch('/Account/me');
        if (response.status === 401) {
            location.replace('index.html');
            return;
        }
        if (!response.ok) throw new Error('Konto konnte nicht geladen werden');
        const me = await response.json();
        if (typeof me.balance !== 'number' || !Number.isFinite(me.balance)) {
            throw new Error('Ungültiges Guthaben');
        }
        balance = me.balance;
        updateBalance();
        accountReady = true;
    } catch {
        document.getElementById('game-message').textContent =
            'Das Guthaben konnte nicht geladen werden. Bitte lade die Seite erneut.';
    }
}

function selectGame(gameName) {
    const message = document.getElementById('game-message');
    if (!accountReady) {
        message.textContent = 'Bitte warte, bis dein Konto geladen wurde.';
        return;
    }
    if (gameName === 'Wild West Slots') {
        location.href = 'wildwest.html';
        return;
    }
    if (gameName === 'Pharaoh') {
        location.href = 'pharaoh.html';
        return;
    }
    if (gameName === 'Mines') {
        location.href = 'mines.html';
        return;
    }
    if (gameName === 'Traffic') {
        location.href = 'traffic.html';
        return;
    }
    if (gameName === 'Rubbellos') {
        location.href = 'rubbellos.html';
        return;
    }
    if (gameName === 'Roulette') {
        location.href = 'roulette.html';
        return;
    }
    message.textContent = 'Dieses Spiel gibt es noch nicht.';
}

async function logout() {
    try {
        await fetch('/Account/logout', { method: 'POST' });
    } finally {
        location.replace('index.html');
    }
}

document.getElementById('logout').addEventListener('click', logout);

// ---------- Code einlösen ----------

const redeemForm = document.getElementById('redeem-form');
const redeemInput = document.getElementById('redeem-code');
const redeemMessage = document.getElementById('redeem-message');
const redeemButton = redeemForm.querySelector('button');

function showRedeemMessage(text, isError) {
    redeemMessage.textContent = text;
    redeemMessage.classList.toggle('error', isError);
}

redeemForm.addEventListener('submit', async event => {
    event.preventDefault();
    const code = redeemInput.value.trim();

    if (code.length < 3) {
        showRedeemMessage('Bitte gib einen gültigen Code ein.', true);
        return;
    }

    redeemButton.disabled = true;
    try {
        const response = await fetch('/Account/me/redeem', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ code })
        });

        if (response.status === 401) {
            location.replace('index.html');
            return;
        }
        if (response.status === 429) {
            showRedeemMessage('Zu viele Versuche. Bitte warte eine Minute.', true);
            return;
        }
        if (!response.ok) {
            const text = await response.text();
            // Eigene Meldungen der API sind reiner Text, Validierungsfehler JSON
            showRedeemMessage(text && !text.startsWith('{') ? text : 'Code ungültig oder abgelaufen.', true);
            return;
        }

        const account = await response.json();
        const before = balance;
        balance = account.balance;
        updateBalance();
        redeemInput.value = '';
        showRedeemMessage(`Code eingelöst: +${(balance - before).toLocaleString('de-CH')} CHF. Viel Glück!`, false);
    } catch {
        showRedeemMessage('Der Code konnte nicht eingelöst werden. Bitte versuche es erneut.', true);
    } finally {
        redeemButton.disabled = false;
    }
});

loadBalance();
