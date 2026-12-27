let socket;

// if (window.location.hostname == "10.0.0.25" || window.location.hostname === '127.0.0.1') {
//     // Connecting from within the local network
//     socket = io("http://10.0.0.25:3000/");
// } else {
//     // Connecting from outside the local network
//     socket = io("http://[your-router-external-ip]:3000/");
// }


socket = io()
// socket = io("localhost:3000")

const turnBtn = document.getElementById('turn');
const diceContainer = document.querySelector('.dice');
const reRollButton = document.querySelector('#reroll-btn');
const sortButton = document.querySelector('#sort-btn');
const storeButton = document.querySelector('#store');

var counters = document.getElementById("counterContainer");

const cardImg = document.getElementById('card-img');
const cardName = document.getElementById("cardName");

const pointCounter = document.getElementById("calcPoints");

const cards = [
    { src: "./Cards/מטבע.png", name: "מטבע", weight: 1, bot: 1 }, // 0
    { src: "./Cards/סירה4.png", name: "קרב ימי 1000", weight: 3, bot: 1000 }, // 1/
    { src: "./Cards/סירה3.png", name: "קרב ימי 500", weight: 3, bot: 500 }, // 2
    { src: "./Cards/סירה2.png", name: "קרב ימי 300", weight: 3, bot: 300 }, // 3
    { src: "./Cards/קוסמת.png", name: "קוסמת", weight: 3, bot: 8 }, // 4
    { src: "./Cards/הפסקת אש.png", name: "הפסקת אש", weight: 2, bot: 11 }, // 5
    { src: "./Cards/קברניט.png", name: "קברניט", weight: 3, bot: 4 }, // 6
    { src: "./Cards/יהלום.png", name: "יהלום", weight: 3, bot: 2 }, // 7
    { src: "./Cards/gulgulet1.png", name: "גולגולת", weight: 3, bot: 61 }, // 8
    { src: "./Cards/gulgulet2.png", name: "שתי גולגלות", weight: 2, bot: 62 }, // 9
    { src: "./Cards/סופה.png", name: "סופה", weight: 2, bot: 10 }, // 10
    { src: "./Cards/מאנקי ביזנס.png", name: "Monkey Business", weight: 2, bot: 5 }, // 11
    { src: "./Cards/תיבה.png", name: "תיבת אוצר", weight: 3, bot: 9 }, // 12
];
const blank = "./Cards/blank.png";

const colors = {
    red: "red",
    diamond: "#1ba7e3",
    monkey: "#977477",
    tuki: "#2a962a",
    coin: "#e3d61b",
    swords: "#d6e1d6",
    island: "#cf3232",
}

const audio = new Audio("./take.mp3");

const DIE_FACES = [
    null,
    { label: 'גולגולת', className: 'red' },
    { label: 'יהלום', className: 'diamond' },
    { label: 'קוף', className: 'monkey' },
    { label: 'תוכי', className: 'tuki' },
    { label: 'מטבע', className: 'coin' },
    { label: 'חרבות', className: 'swords' }
];

const BATTLE_BONUS = {
    "קרב ימי 300": 300,
    "קרב ימי 500": 500,
    "קרב ימי 1000": 1000
};

const DICE_COUNT = 8;

let STOP = 500;

var state = {
    initialized: false,

    diceValues: [],
    lockedDice: new Array(DICE_COUNT).fill(0),
    card: -1,

    island: false,
    noMoreIsland: false,
    skulls: 0, 
    witch: false, 
    witchUsed: false, 
    stormOneReRoll: false, 
    rolls: 0,
    battleWon: 0, 
    treasureLastCounter: new Array(DICE_COUNT).fill(0), 
    // treasureLockedDice: [], 
    // treasureDice: [],
    savedTreasure: new Array(DICE_COUNT).fill(0),

    points: [],
    turn: -1,
    win: false,
    immediate: false,
    turnPoints: 0,
    winnerID: "",
    stopperID: "",
    gameOver: false
}

/* state:
initialized, diceValues, lockedDice, card, island: false, noMoreIsland: false,
skulls: 0, witch: false, witchUsed: false, stormOneReRoll: false, rolls: 0,
battleWon: 0, 
treasureLastCounter: [0, 0, 0, 0, 0, 0], treasureLockedDice, treasureDice,
points, turn, win, turnPoints
*/

let id;
let playerIndex;
let myPoints = 0;
let isMouseDown = false;
let diceListenersEnabled = false;
let storePending = false;
let pendingStartAfterReset = false;
let keydownBound = false;

function handleKeydown(e) {
    if (e.keyCode === 76) { // l
        audio.play();
    }
}

function handleRestartClick() {
    turnBtn.removeEventListener('click', handleRestartClick);
    turnBtn.classList.add("unavailable");
    pendingStartAfterReset = true;
    socket.emit('startOver');
}

function toggleDieLock(die) {
    const idx = Number(die.dataset.index);
    if ((state.diceValues[idx] !== 1 || state.witch) && state.initialized) {
        if (state.lockedDice[idx] === 1) {
            die.classList.remove('locked');
            state.lockedDice[idx] = 0;
        } else {
            state.lockedDice[idx] = 1;
            die.classList.remove("lockedOther");
            die.classList.add('locked');
        }
        updateLocked();
    }
}

function setupGlobalInputListeners() {
    document.addEventListener('mousedown', () => {
        isMouseDown = true;
    });
    document.addEventListener('mouseup', () => {
        isMouseDown = false;
    });

    diceContainer.addEventListener('mousedown', (e) => {
        if (!diceListenersEnabled) return;
        const die = e.target.closest('.die');
        if (die) toggleDieLock(die);
    });
    diceContainer.addEventListener('mouseover', (e) => {
        if (!diceListenersEnabled || !isMouseDown) return;
        const die = e.target.closest('.die');
        if (die) toggleDieLock(die);
    });
}

function createDieElement(value, index) {
    const die = document.createElement('div');
    die.classList.add('die');
    die.dataset.index = index;
    const face = DIE_FACES[value] || DIE_FACES[6];
    die.classList.add(face.className);
    die.textContent = face.label;
    return die;
}

function generateCard() {
    cardImg.src = blank;
    cardName.innerHTML = " "
}

// Generate dice container
function generateDice() {
    diceContainer.innerHTML = '';
    state.diceValues = [];
  
    for (let i = 0; i < 8; i++) {
        const die = document.createElement('div');
        die.classList.add('die');
        die.dataset.index = i;
        diceContainer.appendChild(die);
    }
  
    //addDieEventListeners();
}

function resetState() {
    state.island = false;
    state.noMoreIsland = false;
    state.stormOneReRoll = false;
    state.diceValues = [];
    state.lockedDice = new Array(DICE_COUNT).fill(0);
    state.treasureLastCounter = new Array(DICE_COUNT).fill(0);
    // state.treasureLockedDice = [];
    // state.treasureDice = [];
    state.savedTreasure = new Array(DICE_COUNT).fill(0);
    state.turnPoints = 0;
    state.win = false;
}

function getCardName() {
    return cards[state.card].name;
}

function rollDice() {
    diceContainer.innerHTML = '';
    resetState();
    
    for (let i = 0; i < DICE_COUNT; i++) {
        // Check if die is locked and preserve its value if so
        const value = Math.floor(Math.random() * 6) + 1;
        if (value === 1) {
            state.skulls++;
        }

        diceContainer.appendChild(createDieElement(value, i));
        state.diceValues.push(value);
    }

    if (state.skulls >= 4) {
        state.island = true;
    }

    var cardName = getCardName();
    if ((cardName == "קרב ימי 300") || (cardName == "קרב ימי 500") || (cardName == "קרב ימי 1000")) {
        var swords = 0;
        state.diceValues.forEach(die => {
            if (die == 6) swords++;
        });

    
        state.battleWon = checkBattle(cardName, swords)
    }

    state.initialized = true;
    sendNewState();
}

function checkBattle(cardName, swords) {
    var wantedSwords = 2;
    if (cardName == "קרב ימי 500") wantedSwords = 3;
    else if (cardName == "קרב ימי 1000") wantedSwords = 4;
  
    if (state.skulls >= 3 && state.battleWon == 0) return 0;
    if (state.skulls >= 3 && (state.battleWon == 1 && swords >= wantedSwords)) return 2;
  
    if (swords >= wantedSwords) return 1;
    else return 0;
}

function removeLocked() {
    const dice = document.querySelectorAll('.die');
    dice.forEach(die => {
        die.classList.remove("locked");
        die.classList.remove("lockedOther");
    })
    state.lockedDice = [0, 0, 0, 0, 0, 0, 0, 0];
    updateLocked();
}

function reRoll() {
    const dice = document.querySelectorAll('.die');
    const nextSavedTreasure = new Array(DICE_COUNT).fill(0);
    let gulgolet = 0;

    const lockedDice = [];

    let rolledSkull = false; // wheter a skull was rolled - used in dead island

    let i = 0;
    dice.forEach(die => {
        if (state.lockedDice[i] == 1) {
            if (state.diceValues[i] == 1) {
                die.classList.remove('locked');
                gulgolet++;
            }
            lockedDice.push(i);
            nextSavedTreasure[i] = 0;
        }

        if (state.lockedDice[i] == 0 && state.diceValues[i] != 1) {
            nextSavedTreasure[i] = 1;
        }
        
        i++;
    });

    if (lockedDice.length > 8) {
        alert('איך?????');
        return;
    } else if (gulgolet > 0 && !state.witch) {
        alert('The "גולגולת" die cannot be re-rolled.');
        return;
    } else if (lockedDice.length <= 1) {
        alert('בחייאת יא רמד');
        return;
    } else if (gulgolet == 1 && state.witch && ((state.island && !state.noMoreIsland) || state.skulls < 3)) {
        state.witch = false;
        gulgolet = 0;
        state.skulls--;
        state.witchUsed = true;
    } else if (state.island && state.noMoreIsland) {
        alert("לא יצאה לך גולגולת גבר");
        return;
    } else if (state.skulls >= 3 && !state.island) {
        alert('שלוש גולגולת אחינו');
        removeLocked();
        return;
    } else if (gulgolet != 0) {
        alert("לא אחי")
        return;
    } else if (state.stormOneReRoll && !(state.island && !state.noMoreIsland)) {
        alert("היו לך רק שני גלגולים יא חנטריש");
        removeLocked();
        return;
    }

    state.savedTreasure = nextSavedTreasure;

    lockedDice.forEach(die => {
        const idx = dice[die].dataset.index;
        dice[die].classList.remove('locked');
        removeColor(dice[die]);

        const value = Math.floor(Math.random() * 6) + 1;
        state.diceValues[idx] = value;
        if (value === 1) {
            state.skulls++;
            rolledSkull = true;
        }
    });
    state.lockedDice = new Array(DICE_COUNT).fill(0);

    if (state.island && !rolledSkull) {
        state.noMoreIsland = true;
    }
    const cardName = getCardName();

    if (cardName == "סופה") {
        state.stormOneReRoll = true;
    }

    if ((cardName == "קרב ימי 300") || (cardName == "קרב ימי 500") || (cardName == "קרב ימי 1000")) {
        let swords = 0;
        state.diceValues.forEach(die => {
            if (die == 6) swords++;
        });

        state.battleWon = checkBattle(cardName, swords);
    }

    state.rolls++;
    sendNewState();
}

function removeColor(die) {
    die.classList.remove('red');
    die.classList.remove('monkey');
    die.classList.remove('diamond');
    die.classList.remove('tuki');
    die.classList.remove('coin');
    die.classList.remove('swords');
}

function pickCard() {
    state.skulls = 0
    let totalWeight = 0;
    for (let i = 0; i < cards.length; i++) {
      totalWeight += cards[i].weight;
    }

    let randomNumber = Math.random() * totalWeight;
    var index = 0;
  
    for (let i = 0; i < cards.length; i++) {
      if (randomNumber < cards[i].weight) {
        index = i
        break;
      }
      randomNumber -= cards[i].weight;
    }

    if (cards[index].name == "גולגולת") {
        state.skulls = 1;
    } else if (cards[index].name == "שתי גולגלות") {
        state.skulls = 2;
    } else if (cards[index].name == "קוסמת") {
        state.witch = true;
        state.witchUsed = false;
    }
  
  
    return index
}

function drawCard() {
    state.witch = false;
    state.witchUsed = false;
    state.island = false;
    state.card = pickCard()
    sendNewState()
}

function start() {
    drawCard();
    rollDice();
}

function sortDice() {
    const paired = state.diceValues.map((value, i) => ({
        value,
        locked: state.lockedDice[i] || 0,
        treasure: state.savedTreasure[i] || 0
    }));
    paired.sort((a, b) => a.value - b.value);

    state.diceValues = paired.map(p => p.value);
    state.lockedDice = paired.map(p => p.locked);
    if (getCardName() === "תיבת אוצר") {
        state.savedTreasure = paired.map(p => p.treasure);
    } else {
        state.savedTreasure = new Array(DICE_COUNT).fill(0);
    }

    updateLocked();
    sendNewState();
}

function init() {
    setupGlobalInputListeners();
    generateDice();
    generateCard();
    removeDieEventListeners();
    modals();
}

function addButtonEventListeners() {
    turnBtn.removeEventListener('click', handleRestartClick);
    turnBtn.addEventListener('click', start);
    turnBtn.classList.remove("unavailable");
    
    if (state.initialized) {
        turnBtn.removeEventListener('click', start);
        turnBtn.classList.add("unavailable");

        reRollButton.addEventListener('click', reRoll);
        sortButton.addEventListener("click", sortDice);
        storeButton.addEventListener("click", store);

        reRollButton.classList.remove("unavailable");
        sortButton.classList.remove("unavailable");
        storeButton.classList.remove("unavailable");

        if (!keydownBound) {
            document.addEventListener("keydown", handleKeydown);
            keydownBound = true;
        }
    } else {
        reRollButton.removeEventListener('click', reRoll);
        sortButton.removeEventListener("click", sortDice);
        storeButton.removeEventListener("click", store);

        reRollButton.classList.add("unavailable");
        sortButton.classList.add("unavailable");
        storeButton.classList.add("unavailable");

        if (keydownBound) {
            document.removeEventListener("keydown", handleKeydown);
            keydownBound = false;
        }
    }
}

function removeButtonEventListeners() {
    turnBtn.removeEventListener('click', handleRestartClick);
    turnBtn.removeEventListener('click', start);
    reRollButton.removeEventListener('click', reRoll);
    sortButton.removeEventListener("click", sortDice);
    storeButton.removeEventListener("click", store);

    turnBtn.classList.add("unavailable");
    reRollButton.classList.add("unavailable");
    sortButton.classList.add("unavailable");
    storeButton.classList.add("unavailable");

    if (keydownBound) {
        document.removeEventListener("keydown", handleKeydown);
        keydownBound = false;
    }
}

function addDieEventListeners() {
    diceListenersEnabled = true;
}

function removeDieEventListeners() {
    diceListenersEnabled = false;
}

function addEventListeners() {
    addButtonEventListeners();
    if (state.initialized) {
        addDieEventListeners();
    }
}
function removeEventListeners() {
    removeButtonEventListeners();
    removeDieEventListeners();
}

// Used to determine which cards contribute towards the full chest bonus
function contribute(arr, type) {
    for (var i = 0; i < 8; i++) {
        if (state.diceValues[i] == type) {
            arr[i] = 1;
        }
    }
    return arr
}
function calcPoints() {
    state.win = false;
    if (!state.initialized) return -1;
    // If there is a truce card, the turnn points are calculated at updatePointsClient()

    let regPoints = [0, 0, 0, 100, 200, 500, 1000, 2000, 4000]
    let gemPoints = [0, 100, 200, 400, 600, 1000, 1600, 2700, 4800, 123456 /* win */]

    var points = 0;
    var contributes = [0, 0, 0, 0, 0, 0, 0, 0];

    var diceCounter = [0, 0, 0, 0, 0, 0];
    for (var i = 0; i < 8; i++) {
        diceCounter[state.diceValues[i] - 1]++;
    }

    var cardName = getCardName();
    if (state.island) {
        if (cardName == "הפסקת אש") {
            return -1000 * diceCounter[5];
        } else {
            return 0;
        }
    }

    if (cardName == "הפסקת אש") {
        points -= diceCounter[5] * 1000;
    }

    else if (Object.prototype.hasOwnProperty.call(BATTLE_BONUS, cardName)) {
        const bonus = BATTLE_BONUS[cardName];
        if (state.battleWon == 1) {
            points += bonus;
            points += regPoints[diceCounter[5]];
            contributes = contribute(contributes, 6);
        } else if (state.battleWon == 0) {
            points -= bonus;
        }
    }

    else if (cardName == "תיבת אוצר" && state.skulls >= 3) {
        const treasureSavedCounter = [0, 0, 0, 0, 0, 0];
        for (var i = 0; i < 8; i++) {
            if (state.savedTreasure[i]) {
                treasureSavedCounter[state.diceValues[i] - 1]++;
            }
        }

        points += regPoints[treasureSavedCounter[2]];
        points += regPoints[treasureSavedCounter[3]];
        points += regPoints[treasureSavedCounter[5]];

        points += gemPoints[treasureSavedCounter[1]];
        points += gemPoints[treasureSavedCounter[4]];

        return points;
    }

    if (state.skulls < 3 && !(cardName == "הפסקת אש" && diceCounter[5] > 0)) {
        if (cardName == "יהלום") {
            diceCounter[1]++;
        } else if (cardName == "מטבע") {
            diceCounter[4]++;
        }

        if (diceCounter[1] == 9 || diceCounter[4] == 9) {
            state.win = true;
            state.immediate = true;
            state.winnerID = id;
            state.stopperID = id;
            state.gameOver = true;
            return 8008135;
        }

        if (cardName == "סופה") {
            points += 2 * gemPoints[diceCounter[1]];
            points += 2 * gemPoints[diceCounter[4]];

            contributes = contribute(contributes, 2);
            contributes = contribute(contributes, 5);
        } else {
            points += gemPoints[diceCounter[1]];
            points += gemPoints[diceCounter[4]];

            contributes = contribute(contributes, 2);
            contributes = contribute(contributes, 5);
        }

        if (cardName != "קרב ימי 300" && cardName != "קרב ימי 500" && cardName != "קרב ימי 1000" && cardName != "הפסקת אש" && cardName != "סופה") {
            points += regPoints[diceCounter[5]];
            if (diceCounter[5] >= 3) {
                contributes = contribute(contributes, 6);
            }
        }

        if (cardName == "Monkey Business") {
            points += regPoints[diceCounter[2] + diceCounter[3]];
            if (diceCounter[2] + diceCounter[3] >= 3) {
                contributes = contribute(contributes, 3);
                contributes = contribute(contributes, 4);
            }
        } else if (cardName != "סופה") {
            points += regPoints[diceCounter[2]];
            points += regPoints[diceCounter[3]];
            if (diceCounter[2] >= 3) {
                contributes = contribute(contributes, 3);
            }
            if (diceCounter[3] >= 3) {
                contributes = contribute(contributes, 4);
            }
        }

        var fullChest = true;
        for (var i = 0; i < 8; i++) {
            if (contributes[i] != 1) {
                fullChest = false;
                break;
            }
        }
        if (fullChest) {
            points += 500;
        }

        if (fullChest && cardName == "סופה") {
            points += 500;
        }

        if (cardName == "קברניט") {
            points *= 2;
        }
    }

    return points;
}

function modals() {
    // Get the modal
    var inst = document.getElementById("modalInstructions");
    var points = document.getElementById("modalPoints");
  
    // Get the image and insert it inside the modal - use its "alt" text as a caption
    var instImg = document.getElementById("img01");
    var pointsImg = document.getElementById("img02");
  
    document.getElementById("הוראות").onclick = function() {
        console.log("HHH")
        inst.style.display = "block";
        instImg.src = "./הוראות.png";
    }
    document.getElementById("נקודות").onclick = function() {
        points.style.display = "block";
        pointsImg.src = "./נקודות.png";
    }
  
    // Get the <span> element that closes the modal
    var spanInst = document.getElementsByClassName("close")[0];
    var spanPoints = document.getElementsByClassName("close")[1];
  
    // When the user clicks on <span> (x), close the modal
    spanInst.onclick = function() {
        inst.style.display = "none";
    }
    spanPoints.onclick = function() {
        points.style.display = "none";
    }
  
    pointsImg.addEventListener('click', function() {
        points.style.display = "none";
    })
    instImg.addEventListener('click', function() {
        inst.style.display = "none";
    })
}

init()

///////////////////////////

// Function to update the dice on the client
function updateDiceOnClient(newDiceValues) {
    if (newDiceValues.length < DICE_COUNT) return;

    diceContainer.innerHTML = '';
    state.diceValues = newDiceValues;
    for (let i = 0; i < DICE_COUNT; i++) {
        const die = createDieElement(state.diceValues[i], i);

        if (getCardName() === "תיבת אוצר" && state.savedTreasure[i]) {
            die.classList.add("treasure");
        }
  
        diceContainer.appendChild(die);
    }

    if (state.island) {
        document.body.style.backgroundColor = colors.island;
    } else {
        document.body.style.backgroundColor = "white";
    }
}

function sendNewState() {
    // Emit the new state to the server
    if (state.initialized) {
        state.turnPoints = calcPoints();
        state.win = state.win || myPoints >= STOP;
    }
    socket.emit('updateState', state);
}

function updateLocked() {
    socket.emit("updateLocked", state.lockedDice);
}

function updateCounters(array) {
    counters.innerHTML = ''
    for (var i = 0; i < array.length; i++) {
        var h1 = document.createElement('H1');
        h1.innerHTML = array[i];
        h1.classList.add("child")
        if (i == playerIndex) {
            h1.classList.add("myChild");
        }

        if (i == state.turn) {
            h1.classList.add("playing");
        }
        counters.appendChild(h1)
    }
}

function updateCard(card) {
    if (card == -1) {
        generateCard();
        return;
    }

    cardImg.src = cards[card].src;
    cardName.innerHTML = cards[card].name
}

function updatePointsClient(thisPoints) {
    if (!state.island) {
        if (state.immediate) {
            pointCounter.innerHTML = '<span style="color: green;">בואנה יא גבר ניצחת את כולם</span>';
            return;
        }

        pointCounter.innerHTML = "נקודות: ";
        if (thisPoints > 0) {
            pointCounter.innerHTML += thisPoints;
        } else if (thisPoints === 0) {
            pointCounter.innerHTML += `<span style="color: red;">${thisPoints}</span>`;
        } else {
            const str = (-thisPoints).toString();
            pointCounter.innerHTML += `<span style="color: red;">${str}-</span>`;
        }
    } else {
        pointCounter.innerHTML = "אי המתים: מוריד ";

        let swords = 0;
        state.diceValues.forEach(die => {
            if (die === 6) swords++;
        });        

        if (getCardName() === "קברניט") {
            pointCounter.innerHTML += state.skulls * 200;
            pointCounter.innerHTML += " לכוווולם";
        } else if (getCardName() === "הפסקת אש" && swords > 0) {
            const string = `אי המתים: מוריד ${state.skulls * 100} לכוווולם. מוריד לך ${swords * 1000} יא אפס`;
            pointCounter.innerHTML = `<span style="font-size: 18px;">${string}</span>`;
        } else {
            pointCounter.innerHTML += state.skulls * 100;
            pointCounter.innerHTML += " לכוווולם";
        }
    }
}

function store() {
    if (storePending) return;
    storePending = true;
    removeButtonEventListeners();
    removeDieEventListeners();

    myPoints += state.turnPoints;
    state.points[playerIndex] = myPoints;
    state.win = state.win || myPoints >= STOP;
    socket.emit("updatePoints", state);
    if (state.island) {
        subOthers();
    }
    socket.emit("next");
}

function subOthers() {
    let amount = state.skulls * 100;
    if (getCardName() === "קברניט") amount *= 2;
    socket.emit("subOthers", amount, playerIndex);
}

function markWinner(maxIndex, winnerID, ids, winnerIDs) {
    const highlighted = Array.isArray(winnerIDs) && winnerIDs.length > 0 ? winnerIDs : [winnerID];
    counters.innerHTML = '';
    for (let i = 0; i < state.points.length; i++) {
        const h1 = document.createElement('H1');
        h1.innerHTML = state.points[i];
        h1.classList.add("child");
        if (i === playerIndex) {
            h1.classList.add("myChild");
        }
        if (highlighted.includes(ids[i])) {
            h1.classList.add("winner");
        }
        counters.appendChild(h1);
    }
}

///////////////////////////

// Listen for updates from the server
socket.on('updateStateSockets', (newState) => {
    storePending = false;
    state = newState;
    updateDiceOnClient(newState.diceValues);
    myPoints = state.points[playerIndex];
    const thisPoints = state.turnPoints;

    updatePointsClient(thisPoints);
    updateCounters(state.points);
    updateCard(state.card);
    
    if (state.turn === playerIndex) {
        addEventListeners();
    } else {
        removeEventListeners();
    }

    if (pendingStartAfterReset && state.turn === playerIndex && !state.initialized && !state.gameOver) {
        pendingStartAfterReset = false;
        start();
    }
});

socket.on("updateRedLocked", (redLocked) => {
    const dice = document.querySelectorAll('.die');
    let i = 0;
    dice.forEach(die => {
        if (redLocked[i] === 1) {
            die.classList.add("lockedOther");
        } else {
            die.classList.remove("lockedOther");
        }
        i++;
    });
});

socket.on("newID", (newID, players, stopPoints) => {
    id = newID;
    playerIndex = players;
    if (typeof stopPoints === "number") {
        STOP = stopPoints;
    }
    console.log("My id:", id);
    console.log("My playerIndex:", playerIndex);
});

socket.on("notify", (maxIndex, winnerID, ids, winnerIDs) => {
    storePending = false;
    pendingStartAfterReset = false;
    removeButtonEventListeners();
    removeDieEventListeners();

    document.body.style.backgroundColor = "white";

    if (playerIndex === maxIndex) {
        pointCounter.innerHTML = '<span style="color: green;">בואנה יא גבר ניצחת את כולם</span>';
    } else {
        pointCounter.innerHTML = '<span style="color: red;">חחחח איזה לוזר הפסדת</span>';
    }
    
    markWinner(maxIndex, winnerID, ids, winnerIDs);
});

socket.on("restartPower", () => {
    turnBtn.removeEventListener('click', handleRestartClick);
    turnBtn.classList.remove("unavailable");
    turnBtn.addEventListener('click', handleRestartClick);
});


// Handle color picker changes and send them to the server
// document.getElementById('colorPicker').addEventListener('input', (event) => {
//     const color = event.target.value;
//     //document.getElementById('colorDisplay').style.backgroundColor = color
//     socket.emit('changeColor', color);
// });