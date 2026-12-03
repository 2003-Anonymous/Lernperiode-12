"use strict";

const SYMBOLS = [
    { file: "Bomb.jpg", name: "Dynamit" },
    { file: "Cartoon reward.jpg", name: "Goldsack" },
    { file: "Cowboy.jpg", name: "Cowboy" },
    { file: "Gold_horsehoe.jpg", name: "Hufeisen" },
    { file: "Revolver.jpg", name: "Revolver" },
    { file: "Sheriff.jpg", name: "Sheriffstern" }
];

const STORAGE_KEY = "casinoRoyalBalance";
const JACKPOT = 100000;
const BETS = [10, 25, 50, 100];

const OUTCOMES = [
    {
        name: "Verlust",
        probability: 40,
        multiplier: 0,
        matching: 0
    },
    {
        name: "Kleiner Gewinn",
        probability: 34,
        multiplier: 2,
        matching: 3,
        symbol: 0
    },
    {
        name: "Mittlerer Gewinn",
        probability: 20,
        multiplier: 5,
        matching: 3,
        symbol: 1
    },
    {
        name: "Grosser Gewinn",
        probability: 5,
        multiplier: 15,
        matching: 4,
        symbol: 2
    },
    {
        name: "Mega-Gewinn",
        probability: 0.99,
        multiplier: 50,
        matching: 5,
        symbol: 4
    },
    {
        name: "Jackpot",
        probability: 0.01,
        multiplier: 0,
        matching: 5,
        symbol: 5,
        jackpot: true
    }
];

const spinSound = new Audio("sounds/slotmachine.mp3");

spinSound.volume = 0.6;
spinSound.loop = true;

const tracks = Array.from(
    { length: 5 },
    (_, i) => document.getElementById(`reel${i}`)
);

const balanceEl = document.getElementById("balance");
const betEl = document.getElementById("betValue");
const messageEl = document.getElementById("message");
const winEl = document.getElementById("lastWin");

const spinButton = document.getElementById("spinButton");
const autoButton = document.getElementById("autoButton");
const minusButton = document.getElementById("betMinus");
const plusButton = document.getElementById("betPlus");
const maxButton = document.getElementById("maxBet");

const frame = document.querySelector(".machine-frame");
const payoutRows = document.getElementById("payoutRows");

const processedImages = new Map();

let betIndex = 0;
let spinning = false;
let autoSpin = false;
let autoTimer = null;
let autoRounds = 0;
let ready = false;
let balance = loadBalance();

function roundMoney(value) {
    return Math.round(value * 100) / 100;
}

function formatMoney(value) {
    return value.toLocaleString("de-CH", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function loadBalance() {
    const raw = localStorage.getItem(STORAGE_KEY);

    if (raw === null || raw.trim() === "") {
        return 1000;
    }

    const value = Number(raw);

    return Number.isFinite(value) && value >= 0
        ? roundMoney(value)
        : 1000;
}

function saveBalance() {
    balance = roundMoney(balance);

    localStorage.setItem(
        STORAGE_KEY,
        balance.toFixed(2)
    );

    balanceEl.textContent = formatMoney(balance);
}

function syncBalance() {
    balance = loadBalance();
    balanceEl.textContent = formatMoney(balance);
}

function randomSymbol() {
    return SYMBOLS[
        Math.floor(Math.random() * SYMBOLS.length)
    ];
}

function differentSymbol(symbol) {
    const available = SYMBOLS.filter(
        item => item.file !== symbol.file
    );

    return available[
        Math.floor(Math.random() * available.length)
    ];
}

function removeWhiteBackground(image) {
    const canvas = document.createElement("canvas");

    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;

    const ctx = canvas.getContext("2d", {
        willReadFrequently: true
    });

    ctx.drawImage(image, 0, 0);

    const imageData = ctx.getImageData(
        0,
        0,
        canvas.width,
        canvas.height
    );

    const data = imageData.data;
    const width = canvas.width;
    const height = canvas.height;

    const visited = new Uint8Array(width * height);
    const queue = new Int32Array(width * height);

    let head = 0;
    let tail = 0;

    function checkPixel(x, y) {
        if (
            x < 0 ||
            y < 0 ||
            x >= width ||
            y >= height
        ) {
            return;
        }

        const pos = y * width + x;

        if (visited[pos]) {
            return;
        }

        visited[pos] = 1;

        const i = pos * 4;

        if (
            data[i] > 235 &&
            data[i + 1] > 235 &&
            data[i + 2] > 235
        ) {
            queue[tail++] = pos;
        }
    }

    for (let x = 0; x < width; x++) {
        checkPixel(x, 0);
        checkPixel(x, height - 1);
    }

    for (let y = 0; y < height; y++) {
        checkPixel(0, y);
        checkPixel(width - 1, y);
    }

    while (head < tail) {
        const pos = queue[head++];

        const x = pos % width;
        const y = Math.floor(pos / width);

        data[pos * 4 + 3] = 0;

        checkPixel(x - 1, y);
        checkPixel(x + 1, y);
        checkPixel(x, y - 1);
        checkPixel(x, y + 1);
    }

    ctx.putImageData(imageData, 0, 0);

    return canvas.toDataURL("image/png");
}

async function prepareImages() {
    await Promise.all(
        SYMBOLS.map(symbol => new Promise(resolve => {
            const img = new Image();

            img.onload = () => {
                try {
                    processedImages.set(
                        symbol.file,
                        removeWhiteBackground(img)
                    );
                } catch {
                    processedImages.set(
                        symbol.file,
                        img.src
                    );
                }

                resolve();
            };

            img.onerror = () => {
                processedImages.set(
                    symbol.file,
                    `images/${encodeURIComponent(symbol.file)}`
                );

                resolve();
            };

            img.src =
                `images/${encodeURIComponent(symbol.file)}`;
        }))
    );
}

function symbolNode(symbol) {
    const cell = document.createElement("div");

    cell.className = "symbol";

    const img = document.createElement("img");

    img.src = processedImages.get(symbol.file)
        || `images/${encodeURIComponent(symbol.file)}`;

    img.alt = symbol.name;
    img.draggable = false;

    cell.appendChild(img);

    return cell;
}

function showColumn(track, column) {
    track.classList.remove("rolling");
    track.style.transform = "";

    track.replaceChildren(
        ...column.map(symbolNode)
    );
}

function animateColumn(track) {
    const sequence = Array.from(
        { length: 12 },
        randomSymbol
    );

    track.replaceChildren(
        ...sequence.concat(sequence).map(symbolNode)
    );

    track.classList.remove("rolling");

    void track.offsetWidth;

    track.classList.add("rolling");
}

function wait(ms) {
    return new Promise(
        resolve => setTimeout(resolve, ms)
    );
}

function currentBet() {
    return BETS[betIndex];
}

function updateControls() {
    betEl.textContent = `${currentBet()} CHF`;

    minusButton.disabled =
        spinning || autoSpin || !ready || betIndex === 0;

    plusButton.disabled =
        spinning || autoSpin || !ready ||
        betIndex === BETS.length - 1;

    maxButton.disabled =
        spinning || autoSpin || !ready;

    spinButton.disabled =
        spinning || !ready || autoSpin;

    autoButton.disabled = !ready;

    autoButton.textContent = autoSpin
        ? "AUTO SPIN: AN"
        : "AUTO SPIN: AUS";

    autoButton.setAttribute(
        "aria-pressed",
        String(autoSpin)
    );
}

function setBet(index) {
    if (spinning || autoSpin) {
        return;
    }

    betIndex = Math.max(
        0,
        Math.min(BETS.length - 1, index)
    );

    updateControls();
}

function chooseOutcome() {
    const random = Math.random() * 100;

    let cumulative = 0;

    for (const outcome of OUTCOMES) {
        cumulative += outcome.probability;

        if (random < cumulative) {
            return outcome;
        }
    }

    return OUTCOMES[OUTCOMES.length - 1];
}

function generateColumns(outcome) {
    const columns = Array.from(
        { length: 5 },
        () => Array.from(
            { length: 3 },
            randomSymbol
        )
    );

    if (outcome.matching === 0) {
        const first = columns[0][1];

        if (
            columns[1][1].file === first.file &&
            columns[2][1].file === first.file
        ) {
            columns[2][1] = differentSymbol(first);
        }

        return columns;
    }

    const winningSymbol = SYMBOLS[outcome.symbol];

    for (let i = 0; i < outcome.matching; i++) {
        columns[i][1] = winningSymbol;
    }

    if (outcome.matching < 5) {
        columns[outcome.matching][1] =
            differentSymbol(winningSymbol);
    }

    return columns;
}

function calculateWin(outcome, stake) {
    if (outcome.jackpot) {
        return JACKPOT;
    }

    return roundMoney(
        stake * outcome.multiplier
    );
}

function stopAutoSpin() {
    autoSpin = false;
    autoRounds = 0;

    clearTimeout(autoTimer);

    autoTimer = null;

    updateControls();
}

async function spin() {
    if (spinning || !ready) {
        return;
    }

    syncBalance();

    const stake = currentBet();

    if (balance < stake) {
        stopAutoSpin();

        messageEl.textContent =
            "Nicht genügend Spielgeld für diesen Einsatz.";

        return;
    }

    spinning = true;

    if (autoSpin) {
        autoRounds--;
    }

    spinSound.pause();
    spinSound.currentTime = 0;

    spinSound.play().catch(() => {});

    frame.classList.remove("winner");

    balance = roundMoney(balance - stake);

    saveBalance();
    updateControls();

    messageEl.textContent =
        "Die Walzen drehen sich ...";

    winEl.textContent = "0 CHF";

    const outcome = chooseOutcome();

    const columns = generateColumns(outcome);

    tracks.forEach(animateColumn);

    try {
        for (let i = 0; i < tracks.length; i++) {
            await wait(i === 0 ? 1100 : 450);

            showColumn(
                tracks[i],
                columns[i]
            );
        }

        const payout = calculateWin(
            outcome,
            stake
        );

        if (payout > 0) {
            balance = roundMoney(
                loadBalance() + payout
            );

            saveBalance();

            winEl.textContent =
                `${formatMoney(payout)} CHF`;

            if (outcome.jackpot) {
                messageEl.textContent =
                    `JACKPOT: ${formatMoney(JACKPOT)} CHF Spielgeld!`;

                stopAutoSpin();

            } else {
                messageEl.textContent =
                    `${outcome.name}: ` +
                    `${formatMoney(payout)} CHF Auszahlung.`;
            }

            frame.classList.add("winner");

        } else {
            messageEl.textContent =
                `Kein Gewinn. Einsatz verloren: ${formatMoney(stake)} CHF.`;
        }

    } finally {
        spinSound.pause();
        spinSound.currentTime = 0;

        spinning = false;

        updateControls();
    }

    if (autoSpin && autoRounds > 0) {
        autoTimer = setTimeout(() => {
            autoTimer = null;

            if (autoSpin && !spinning) {
                spin();
            }
        }, 750);

    } else if (autoSpin) {
        stopAutoSpin();
    }
}

minusButton.addEventListener("click", () => {
    setBet(betIndex - 1);
});

plusButton.addEventListener("click", () => {
    setBet(betIndex + 1);
});

maxButton.addEventListener("click", () => {
    setBet(BETS.length - 1);
});

spinButton.addEventListener("click", spin);

autoButton.addEventListener("click", () => {
    if (autoSpin) {
        stopAutoSpin();
        return;
    }

    autoSpin = true;
    autoRounds = 10;

    updateControls();

    if (!spinning) {
        spin();
    }
});

function createPaytable() {
    payoutRows.innerHTML = "";

    OUTCOMES.forEach(outcome => {
        const row = document.createElement("div");

        if (outcome.jackpot) {
            row.classList.add("jackpot-row");
        }

        if (outcome.matching > 0) {
            const symbol = SYMBOLS[outcome.symbol];

            const img = document.createElement("img");

            img.src = processedImages.get(symbol.file)
                || `images/${encodeURIComponent(symbol.file)}`;

            img.alt = symbol.name;

            row.appendChild(img);
        }

        const label = document.createElement("span");

        const probability =
            outcome.probability.toLocaleString("de-CH");

        let description;

        if (outcome.jackpot) {
            description =
                `5 Sheriffsterne: ${formatMoney(JACKPOT)} CHF`;

        } else if (outcome.matching > 0) {
            description =
                `${outcome.matching}× ` +
                `${SYMBOLS[outcome.symbol].name}: ` +
                `${outcome.multiplier}× Einsatz`;

        } else {
            description = "Keine Auszahlung";
        }

        label.textContent =
            `${outcome.name} | ${probability} % | ${description}`;

        row.appendChild(label);

        payoutRows.appendChild(row);
    });
}

window.addEventListener("pageshow", syncBalance);

window.addEventListener("storage", event => {
    if (
        event.key === STORAGE_KEY ||
        event.key === null
    ) {
        syncBalance();
    }
});

window.addEventListener("pagehide", () => {
    stopAutoSpin();
    spinSound.pause();
});

async function initializeGame() {
    updateControls();
    saveBalance();

    await prepareImages();

    createPaytable();

    document.querySelector(".paytable p").textContent =
        "Es zählt die mittlere Reihe. " +
        "Gewinnwahrscheinlichkeit: 60 %. " +
        "Die Ergebnisse werden zufällig anhand " +
        "der Gewinntabelle bestimmt.";

    tracks.forEach(track => {
        showColumn(
            track,
            Array.from(
                { length: 3 },
                randomSymbol
            )
        );
    });

    ready = true;

    updateControls();
}

initializeGame();