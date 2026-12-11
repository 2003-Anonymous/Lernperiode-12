"use strict";

const balanceDisplay = document.getElementById("balance");
const betInput = document.getElementById("bet");
const sizeSelect = document.getElementById("boardSize");
const bombsSelect = document.getElementById("bombs");
const riskDisplay = document.getElementById("risk");
const multiplierDisplay = document.getElementById("multiplier");
const payoutDisplay = document.getElementById("payout");

const startButton = document.getElementById("startButton");
const cashoutButton = document.getElementById("cashoutButton");
const halfBetButton = document.getElementById("halfBet");
const doubleBetButton = document.getElementById("doubleBet");
const soundButton = document.getElementById("soundButton");

const gameBoard = document.getElementById("gameBoard");
const gameHint = document.getElementById("gameHint");

const diamondsLeftDisplay = document.getElementById("diamondsLeft");
const diamondsFoundDisplay = document.getElementById("diamondsFound");
const bombsCountDisplay = document.getElementById("bombsCount");

const resultOverlay = document.getElementById("resultOverlay");
const resultIcon = document.getElementById("resultIcon");
const resultTitle = document.getElementById("resultTitle");
const resultDescription = document.getElementById("resultDescription");
const resultAmount = document.getElementById("resultAmount");
const closeResult = document.getElementById("closeResult");

const BALANCE_KEY = "casinoRoyalBalance";
const HIGH_WIN_KEY = "casinoRoyalMinesHighestWin";

const restartButton = document.createElement("button");

restartButton.id = "restartButton";
restartButton.className = "restart-button";
restartButton.type = "button";
restartButton.textContent = "↻ NEUSTART";

cashoutButton.after(restartButton);

const historyPanel = document.createElement("div");

historyPanel.className = "history-panel";

historyPanel.innerHTML = `
    <div class="history-card win-history">
        <span>Letzter Gewinn</span>
        <strong id="lastWin">0.00 CHF</strong>
    </div>

    <div class="history-card loss-history">
        <span>Letzter Verlust</span>
        <strong id="lastLoss">0.00 CHF</strong>
    </div>

    <div class="history-card highest-win-history">
        <span>Persönlicher Höchstgewinn</span>
        <strong id="highestWin">0.00 CHF</strong>
    </div>
`;

document.querySelector(".board-header").after(historyPanel);

const lastWinDisplay = document.getElementById("lastWin");
const lastLossDisplay = document.getElementById("lastLoss");
const highestWinDisplay = document.getElementById("highestWin");

const DIAMOND_ICON = `
<svg viewBox="0 0 100 100" aria-hidden="true">
    <polygon points="23,17 77,17 96,40 50,91 4,40"
             fill="#22c984" stroke="#9bf7c8" stroke-width="2"/>
    <polygon points="23,17 35,40 4,40"
             fill="#9bf7c8"/>
    <polygon points="23,17 77,17 65,40 35,40"
             fill="#63efb1"/>
    <polygon points="77,17 96,40 65,40"
             fill="#13a56b"/>
    <polygon points="4,40 35,40 50,91"
             fill="#149c69"/>
    <polygon points="35,40 65,40 50,91"
             fill="#43e5a2"/>
    <polygon points="65,40 96,40 50,91"
             fill="#087c50"/>
    <path d="M23 17 L35 40 L50 91 M77 17 L65 40 L50 91 M4 40 H96"
          fill="none" stroke="#b3ffdb"
          stroke-width="1.5" opacity="0.65"/>
</svg>`;

const BOMB_ICON = `
<svg viewBox="0 0 100 100" aria-hidden="true">
    <circle cx="44" cy="58" r="32"
            fill="#263345" stroke="#73839a"
            stroke-width="2"/>
    <ellipse cx="33" cy="44" rx="12" ry="8"
             fill="#68788f" opacity="0.7"/>
    <rect x="37" y="20" width="18" height="13"
          rx="4" fill="#8290a1"/>
    <path d="M46 21 Q49 2 66 13 Q75 19 81 10"
          stroke="#c8a76b" stroke-width="5"
          fill="none" stroke-linecap="round"/>
    <path d="M81 1 V19 M72 10 H90 M75 4 L87 16 M87 4 L75 16"
          stroke="#ffb438" stroke-width="4"
          stroke-linecap="round"/>
    <circle cx="81" cy="10" r="4"
            fill="#fff2aa"/>
</svg>`;

let balance = loadBalance();

let boardSize = 5;
let totalTiles = 25;
let bombCount = 3;

let board = [];
let tiles = [];
let revealedTiles = new Set();

let gameActive = false;
let animationRunning = false;

let currentBet = 0;
let diamondsFound = 0;
let multiplier = 1;
let payout = 0;

let lastWin = 0;
let lastLoss = 0;
let highestWin = loadHighestWin();

let soundEnabled = true;
let audioContext = null;

function roundMoney(value) {
    return Math.round(value * 100) / 100;
}

function formatMoney(value) {
    return value.toLocaleString("de-CH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    }) + " CHF";
}

function loadBalance() {
    try {
        const stored = localStorage.getItem(BALANCE_KEY);

        if (stored !== null && stored.trim() !== "") {
            const value = Number(stored);

            if (Number.isFinite(value) && value >= 0) {
                return roundMoney(value);
            }
        }

    } catch {
        console.warn("Guthaben konnte nicht geladen werden.");
    }

    return 1000;
}

function saveBalance() {
    try {
        localStorage.setItem(
            BALANCE_KEY,
            balance.toFixed(2)
        );

    } catch {
        console.warn("Guthaben konnte nicht gespeichert werden.");
    }
}

function loadHighestWin() {
    try {
        const stored = localStorage.getItem(HIGH_WIN_KEY);

        if (stored !== null) {
            const value = Number(stored);

            if (Number.isFinite(value) && value >= 0) {
                return roundMoney(value);
            }
        }

    } catch {
        console.warn("Höchstgewinn konnte nicht geladen werden.");
    }

    return 0;
}

function saveHighestWin() {
    try {
        localStorage.setItem(
            HIGH_WIN_KEY,
            highestWin.toFixed(2)
        );

    } catch {
        console.warn("Höchstgewinn konnte nicht gespeichert werden.");
    }
}

function updateHighestWin(profit) {
    highestWin = Math.max(
        highestWin,
        loadHighestWin()
    );

    if (profit > highestWin) {
        highestWin = roundMoney(profit);

        saveHighestWin();
    }
}

function updateBalance() {
    balanceDisplay.textContent = formatMoney(balance);

    saveBalance();
}

function updateHistory() {
    lastWinDisplay.textContent =
        lastWin > 0
            ? "+" + formatMoney(lastWin)
            : formatMoney(0);

    lastLossDisplay.textContent =
        lastLoss > 0
            ? "−" + formatMoney(lastLoss)
            : formatMoney(0);

    highestWinDisplay.textContent =
        formatMoney(highestWin);
}

function setMessage(message, type = "") {
    gameHint.textContent = message;

    gameHint.className = "game-hint";

    if (type) {
        gameHint.classList.add(type);
    }
}

function updateBombOptions() {
    const previousValue = Number(bombsSelect.value) || 3;

    bombsSelect.innerHTML = "";

    const maximum = Math.min(20, totalTiles - 1);

    for (let i = 1; i <= maximum; i++) {
        const option = document.createElement("option");

        option.value = i;

        option.textContent = i === 1
            ? "1 Bombe"
            : i + " Bomben";

        bombsSelect.appendChild(option);
    }

    bombCount = Math.min(previousValue, maximum);

    bombsSelect.value = bombCount;
}

function createBoard() {
    gameBoard.innerHTML = "";

    gameBoard.style.setProperty(
        "--columns",
        boardSize
    );

    gameBoard.dataset.size = boardSize;

    tiles = [];

    for (let i = 0; i < totalTiles; i++) {
        const tile = document.createElement("button");

        tile.type = "button";
        tile.className = "tile";
        tile.disabled = true;

        tile.setAttribute(
            "aria-label",
            "Feld " + (i + 1)
        );

        tile.addEventListener("click", () => {
            revealTile(i);
        });

        gameBoard.appendChild(tile);

        tiles.push(tile);
    }
}

function generateBoard() {
    board = Array(totalTiles).fill("diamond");

    const positions = Array.from(
        { length: totalTiles },
        (_, index) => index
    );

    for (let i = positions.length - 1; i > 0; i--) {
        const j = Math.floor(
            Math.random() * (i + 1)
        );

        [positions[i], positions[j]] =
            [positions[j], positions[i]];
    }

    for (let i = 0; i < bombCount; i++) {
        board[positions[i]] = "bomb";
    }
}

function resetBoard() {
    revealedTiles.clear();

    diamondsFound = 0;
    multiplier = 1;
    payout = 0;

    createBoard();

    tiles.forEach(tile => {
        tile.disabled = false;
    });

    updateStats();
}

function updateStats() {
    diamondsFoundDisplay.textContent =
        diamondsFound;

    diamondsLeftDisplay.textContent =
        totalTiles - bombCount - diamondsFound;

    bombsCountDisplay.textContent =
        bombCount;

    riskDisplay.textContent =
        (bombCount / totalTiles * 100).toFixed(2) + " %";

    multiplierDisplay.textContent =
        multiplier.toFixed(2) + "×";

    payoutDisplay.textContent =
        formatMoney(payout);
}

function updateControls() {
    const locked =
        gameActive ||
        animationRunning ||
        !resultOverlay.hidden;

    startButton.disabled = locked;

    cashoutButton.disabled =
        !gameActive ||
        animationRunning ||
        diamondsFound === 0;

    restartButton.disabled = locked;

    betInput.disabled = locked;
    sizeSelect.disabled = locked;
    bombsSelect.disabled = locked;
    halfBetButton.disabled = locked;
    doubleBetButton.disabled = locked;

    startButton.textContent = gameActive
        ? "SPIEL LÄUFT"
        : animationRunning
            ? "RUNDE BEENDET"
            : "SPIEL STARTEN";

    gameBoard.classList.toggle(
        "active",
        gameActive
    );
}

function restartGame() {
    if (
        gameActive ||
        animationRunning ||
        !resultOverlay.hidden
    ) {
        return;
    }

    gameActive = false;
    animationRunning = false;

    currentBet = 0;
    diamondsFound = 0;
    multiplier = 1;
    payout = 0;

    board = [];

    revealedTiles.clear();

    resultOverlay.hidden = true;

    gameBoard.classList.remove(
        "active",
        "shake"
    );

    createBoard();

    updateStats();
    updateControls();
    updateHistory();

    syncBalance();

    setMessage(
        "Spielfeld zurückgesetzt. Starte eine neue Runde."
    );
}

function changeBoardSize() {
    if (
        gameActive ||
        animationRunning ||
        !resultOverlay.hidden
    ) {
        return;
    }

    boardSize = Number(sizeSelect.value);

    totalTiles = boardSize * boardSize;

    updateBombOptions();

    diamondsFound = 0;
    multiplier = 1;
    payout = 0;

    revealedTiles.clear();

    createBoard();

    updateStats();
    updateControls();

    setMessage(
        "Spielfeldgrösse wurde angepasst."
    );
}

function startGame() {
    if (
        gameActive ||
        animationRunning ||
        !resultOverlay.hidden
    ) {
        return;
    }

    balance = loadBalance();

    balanceDisplay.textContent =
        formatMoney(balance);

    const bet = roundMoney(
        Number(betInput.value)
    );

    const selectedBombs =
        Number(bombsSelect.value);

    if (!Number.isFinite(bet) || bet < 1) {
        setMessage(
            "Der Mindesteinsatz beträgt 1 CHF.",
            "error"
        );

        return;
    }

    if (bet > balance) {
        setMessage(
            "Du hast nicht genügend Spielgeld.",
            "error"
        );

        return;
    }

    if (
        !Number.isInteger(selectedBombs) ||
        selectedBombs < 1 ||
        selectedBombs >= totalTiles
    ) {
        setMessage(
            "Ungültige Bombenanzahl.",
            "error"
        );

        return;
    }

    currentBet = bet;
    bombCount = selectedBombs;

    balance = roundMoney(
        balance - currentBet
    );

    generateBoard();

    resetBoard();

    gameActive = true;

    payout = currentBet;

    updateBalance();
    updateStats();
    updateControls();

    setMessage(
        "Runde gestartet! Wähle ein Feld."
    );
}

function calculateMultiplier() {
    let probability = 1;

    for (let i = 0; i < diamondsFound; i++) {
        probability *=
            (totalTiles - bombCount - i) /
            (totalTiles - i);
    }

    return 1 / probability;
}

function revealTile(index) {
    if (
        !gameActive ||
        animationRunning ||
        revealedTiles.has(index)
    ) {
        return;
    }

    const tile = tiles[index];

    revealedTiles.add(index);

    tile.disabled = true;

    tile.classList.add("revealed");

    if (board[index] === "bomb") {
        tile.innerHTML = BOMB_ICON;

        tile.classList.add(
            "bomb",
            "hit"
        );

        tile.setAttribute(
            "aria-label",
            "Bombe"
        );

        loseGame(tile);

        return;
    }

    tile.innerHTML = DIAMOND_ICON;

    tile.classList.add("diamond");

    tile.setAttribute(
        "aria-label",
        "Diamant"
    );

    diamondsFound++;

    multiplier = calculateMultiplier();

    payout = roundMoney(
        currentBet * multiplier
    );

    playSound("diamond");

    updateStats();
    updateControls();

    if (
        diamondsFound ===
        totalTiles - bombCount
    ) {
        cashOut();

        return;
    }

    setMessage(
        diamondsFound + " Diamant(en) gefunden.",
        "success"
    );
}

function revealAllTiles() {
    tiles.forEach((tile, index) => {
        tile.disabled = true;

        if (revealedTiles.has(index)) {
            return;
        }

        tile.classList.add("hidden-result");

        if (board[index] === "bomb") {
            tile.innerHTML = BOMB_ICON;

            tile.classList.add("bomb");

            tile.setAttribute(
                "aria-label",
                "Bombe"
            );

        } else {
            tile.innerHTML = DIAMOND_ICON;

            tile.classList.add("diamond");

            tile.setAttribute(
                "aria-label",
                "Diamant"
            );
        }
    });
}

function createExplosion(tile) {
    gameBoard.classList.add("shake");

    const flash = document.createElement("span");

    flash.className = "explosion-flash";

    tile.appendChild(flash);

    const shockwave = document.createElement("span");

    shockwave.className = "shockwave";

    tile.appendChild(shockwave);

    const colors = [
        "#ffce63",
        "#ff7b32",
        "#ff4336",
        "#fff0bd"
    ];

    for (let i = 0; i < 30; i++) {
        const particle = document.createElement("span");

        particle.className = "explosion-particle";

        const angle =
            Math.random() * Math.PI * 2;

        const distance =
            40 + Math.random() * 100;

        const x =
            Math.cos(angle) * distance;

        const y =
            Math.sin(angle) * distance;

        particle.style.setProperty(
            "--x",
            x + "px"
        );

        particle.style.setProperty(
            "--y",
            y + "px"
        );

        particle.style.background =
            colors[
                Math.floor(
                    Math.random() * colors.length
                )
            ];

        tile.appendChild(particle);
    }

    playSound("explosion");

    setTimeout(() => {
        gameBoard.classList.remove("shake");

        tile.querySelectorAll(
            ".explosion-particle, .explosion-flash, .shockwave"
        ).forEach(element => {
            element.remove();
        });

    }, 800);
}

function loseGame(tile) {
    gameActive = false;
    animationRunning = true;

    lastLoss = currentBet;

    payout = 0;
    multiplier = 0;

    updateHistory();

    tiles.forEach(field => {
        field.disabled = true;
    });

    updateStats();
    updateControls();

    setMessage(
        "Bombe getroffen!",
        "error"
    );

    createExplosion(tile);

    const reducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)"
    ).matches;

    setTimeout(() => {
        revealAllTiles();

        animationRunning = false;

        showResult(
            "loss",
            "GAME OVER",
            "Du hast eine Bombe getroffen.",
            -currentBet
        );

        setMessage(
            "Runde beendet. Einsatz verloren: " +
            formatMoney(currentBet),
            "error"
        );

        updateControls();

    }, reducedMotion ? 0 : 900);
}

function cashOut() {
    if (
        !gameActive ||
        animationRunning ||
        diamondsFound === 0
    ) {
        return;
    }

    gameActive = false;

    const netProfit = roundMoney(
        payout - currentBet
    );

    lastWin = netProfit;

    balance = roundMoney(
        loadBalance() + payout
    );

    updateBalance();

    updateHighestWin(netProfit);

    updateHistory();

    revealAllTiles();

    updateStats();
    updateControls();

    showResult(
        "win",
        "GEWONNEN",
        "Auszahlung: " + formatMoney(payout),
        netProfit
    );

    setMessage(
        "Runde beendet. Gewinn: " +
        formatMoney(netProfit),
        "success"
    );
}

function showResult(type, title, description, amount) {
    resultOverlay.className =
        "result-overlay " + type;

    resultIcon.innerHTML = type === "win"
        ? DIAMOND_ICON
        : BOMB_ICON;

    resultTitle.textContent = title;

    resultDescription.textContent =
        description;

    resultAmount.textContent =
        (amount > 0 ? "+" : amount < 0 ? "−" : "") +
        formatMoney(Math.abs(amount));

    resultOverlay.hidden = false;

    updateControls();

    closeResult.focus();
}

function hideResult() {
    resultOverlay.hidden = true;

    updateControls();

    startButton.focus();
}

function changeBet(factor) {
    if (
        gameActive ||
        animationRunning ||
        !resultOverlay.hidden
    ) {
        return;
    }

    balance = loadBalance();

    if (balance < 1) {
        setMessage(
            "Nicht genügend Spielgeld.",
            "error"
        );

        return;
    }

    const value = Number(betInput.value) || 1;

    const newBet = Math.min(
        balance,
        Math.max(1, value * factor)
    );

    betInput.value =
        roundMoney(newBet).toFixed(2);
}

function getAudioContext() {
    if (!audioContext) {
        const AudioContext =
            window.AudioContext ||
            window.webkitAudioContext;

        if (!AudioContext) {
            return null;
        }

        audioContext = new AudioContext();
    }

    if (audioContext.state === "suspended") {
        audioContext.resume().catch(() => {});
    }

    return audioContext;
}

function playSound(type) {
    if (!soundEnabled) {
        return;
    }

    try {
        const context = getAudioContext();

        if (!context) {
            return;
        }

        const now = context.currentTime;

        if (type === "diamond") {
            const oscillator =
                context.createOscillator();

            const gain =
                context.createGain();

            oscillator.type = "sine";

            oscillator.frequency.setValueAtTime(
                650,
                now
            );

            oscillator.frequency.exponentialRampToValueAtTime(
                1050,
                now + 0.12
            );

            gain.gain.setValueAtTime(
                0.18,
                now
            );

            gain.gain.exponentialRampToValueAtTime(
                0.001,
                now + 0.18
            );

            oscillator.connect(gain);

            gain.connect(context.destination);

            oscillator.start(now);

            oscillator.stop(now + 0.2);

        } else if (type === "explosion") {
            const duration = 1.2;

            const buffer = context.createBuffer(
                1,
                Math.floor(
                    context.sampleRate * duration
                ),
                context.sampleRate
            );

            const data = buffer.getChannelData(0);

            for (let i = 0; i < data.length; i++) {
                const progress = i / data.length;

                data[i] =
                    (Math.random() * 2 - 1) *
                    Math.pow(1 - progress, 2);
            }

            const noise =
                context.createBufferSource();

            noise.buffer = buffer;

            const filter =
                context.createBiquadFilter();

            filter.type = "lowpass";

            filter.frequency.setValueAtTime(
                850,
                now
            );

            filter.frequency.exponentialRampToValueAtTime(
                80,
                now + duration
            );

            const noiseGain =
                context.createGain();

            noiseGain.gain.setValueAtTime(
                0.65,
                now
            );

            noiseGain.gain.exponentialRampToValueAtTime(
                0.001,
                now + duration
            );

            noise.connect(filter);

            filter.connect(noiseGain);

            noiseGain.connect(context.destination);

            const bass =
                context.createOscillator();

            const bassGain =
                context.createGain();

            bass.type = "sine";

            bass.frequency.setValueAtTime(
                100,
                now
            );

            bass.frequency.exponentialRampToValueAtTime(
                35,
                now + 0.8
            );

            bassGain.gain.setValueAtTime(
                0.45,
                now
            );

            bassGain.gain.exponentialRampToValueAtTime(
                0.001,
                now + 0.9
            );

            bass.connect(bassGain);

            bassGain.connect(context.destination);

            noise.start(now);
            noise.stop(now + duration);

            bass.start(now);
            bass.stop(now + 0.9);
        }

    } catch {
        console.warn(
            "Sound konnte nicht abgespielt werden."
        );
    }
}

function toggleSound() {
    soundEnabled = !soundEnabled;

    soundButton.textContent = soundEnabled
        ? "Sound: AN"
        : "Sound: AUS";

    soundButton.setAttribute(
        "aria-pressed",
        String(soundEnabled)
    );
}

function syncBalance() {
    balance = loadBalance();

    balanceDisplay.textContent =
        formatMoney(balance);
}

startButton.addEventListener(
    "click",
    startGame
);

cashoutButton.addEventListener(
    "click",
    cashOut
);

restartButton.addEventListener(
    "click",
    restartGame
);

sizeSelect.addEventListener(
    "change",
    changeBoardSize
);

bombsSelect.addEventListener("change", () => {
    if (
        gameActive ||
        animationRunning ||
        !resultOverlay.hidden
    ) {
        return;
    }

    bombCount = Number(bombsSelect.value);

    diamondsFound = 0;
    multiplier = 1;
    payout = 0;

    revealedTiles.clear();

    createBoard();

    updateStats();
    updateControls();

    setMessage(
        "Bombenanzahl wurde angepasst."
    );
});

halfBetButton.addEventListener("click", () => {
    changeBet(0.5);
});

doubleBetButton.addEventListener("click", () => {
    changeBet(2);
});

soundButton.addEventListener(
    "click",
    toggleSound
);

closeResult.addEventListener(
    "click",
    hideResult
);

document.addEventListener("keydown", event => {
    if (resultOverlay.hidden) {
        return;
    }

    if (event.key === "Escape") {
        hideResult();
    }

    if (event.key === "Tab") {
        event.preventDefault();

        closeResult.focus();
    }
});

window.addEventListener("storage", event => {
    if (
        event.key === BALANCE_KEY ||
        event.key === null
    ) {
        syncBalance();
    }

    if (
        event.key === HIGH_WIN_KEY ||
        event.key === null
    ) {
        highestWin = loadHighestWin();

        updateHistory();
    }
});

window.addEventListener("pageshow", () => {
    syncBalance();

    highestWin = loadHighestWin();

    updateHistory();
});

function initializeGame() {
    boardSize = Number(sizeSelect.value);

    totalTiles = boardSize * boardSize;

    updateBombOptions();

    createBoard();

    updateBalance();
    updateStats();
    updateHistory();
    updateControls();
}

initializeGame();