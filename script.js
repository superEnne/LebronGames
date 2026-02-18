// --- DATA: QUIZ QUESTIONS ---
const QUIZ_DATA = [
    { q: "A scientist presents a research paper using technical jargon. What style is this?", options: ["Consultative", "Formal", "Frozen", "Casual"], answer: 1 },
    { q: "Which is the best example of a 'Frozen' style?", options: ["A judge reading a verdict in court.", "The lyrics of a country's National Anthem.", "A scripted corporate HR training video.", "A professors syllabus."], answer: 1 },
    { q: "If a student talks to their teacher using 'Casual' style (e.g., 'Hey, what's up?'), why is this considered a communicative breakdown? ", options: ["The teacher might not understand the slang.", "The student has failed to adapt to a Consultative or Formal context.", "Casual style is only for family members.", "It is actually appropriate if the student is a fast learner."], answer: 1 },
    { q: "What is the primary difference between 'Formal' and 'Consultative' styles? ", options: ["Formal is spoken; Consultative is written.", "Formal is two-way; Consultative is one-way.", "Formal is one-way (no interaction); Consultative is two-way (feedback). ", "Formal uses slang; Consultative uses jargon."], answer: 2 },
    { q: "During a board meeting, the CEO says,  'We need to pivot our strategy. ' A board member asks for clarification, and they discuss. This interaction is:.", options: ["Formal", "Consultative", "Frozen", "Intimate"], answer: 1 },
    { q: "Identify the style: 'I, [Name], take you, [Name], to be my lawfully wedded husband/wife...'", options: ["Intimate", "Formal", "Frozen", "Casual"], answer: 2 },
    { q: "Which situation would most likely require an 'Intimate' speech style? ", options: ["A Job interview", "A secret shared between lifelong best friends.", "A customer complaining to a manager.", "A student asking a librarian for help."], answer: 2 },
    { q: "You are writing a letter of recommendation for a former employee. Which style should you use? ", options: ["Consultative", "Formal", "Frozen", "Casual"], answer: 1 },
    { q: "In a 'Consultative' style, the speaker is likely to:", options: ["Use 'insider' nicknames. ", "Recite a memorized script.", "Provide background information because the listener isn't an 'insider.'", "Use incomplete sentences and non-verbal grunts."], answer: 2 },
    { q: "Imagine a priest and a parishioner are friends. In the confessional, they use Style A. Over lunch, they use Style B. What are the styles?", options: ["A: Frozen; B: Intimate", "A: Consultative; B: Casual ", "A: Formal; B: Consultative", "A: Frozen; B: Formal"], answer: 1 }
];

// --- DATA: SOCIAL CHAMELEON ---
const CHAMELEON_DATA = [
    {
        scenario: "You just won a prestigious 'Students of the Year' award that comes with a scholarship. You are incredibly excited, but you need to share this news with 3 very different people.",
        subs: [
            { target: "Best Friend", context: "Also applied but didn't win.", style: "Intimate / Casual", goal: "Share joy but be sensitive to their disappointment." },
            { target: "Scholarship Committee", context: "Writing a Thank-You Letter.", style: "Formal", goal: "Express gratitude and professionalism without sounding overly emotional." },
            { target: "Teacher", context: "Who helped you study.", style: "Consultative", goal: "Acknowledge help while keeping it professional and respectful." }
        ]
    }
];

// --- DATA: GUESS THE WORD ---
const GUESS_DATA = [
    { id: "teacher", answer: "Example", img: "teacher1.png" },
    { id: "casual", answer: "Question 1", img: "casual.png" },
    { id: "frozen", answer: "Question 2", img: "frozen.png" },
    { id: "formal", answer: "Question 3", img: "formal.png" },
    { id: "speech", answer: "Question 4", img: "speech.png" },
    { id: "intimate", answer: "Question 5", img: "intimate.png" }
];

// --- CONFIGURATION ---
const HEARTBEAT_INTERVAL = 10000; // Player sends pulse every 10s
const PRESENCE_TIMEOUT = 30000;   // Host kills player if no pulse for 30s

// --- FIREBASE CONFIGURATION ---
let firebaseConfig = {
    apiKey: "AIzaSyCmgWRXVlYsMGxqPiYzmHyKhV8Y1twxYR4", 
    authDomain: "lebrongames-e58a4.firebaseapp.com", 
    projectId: "lebrongames-e58a4", 
    storageBucket: "lebrongames-e58a4.firebasestorage.app", 
    messagingSenderId: "15695098639", 
    appId: "1:15695098639:web:80892d33fc12fc935b847a"
};

if (!firebaseConfig.apiKey && typeof __firebase_config !== 'undefined') {
    firebaseConfig = JSON.parse(__firebase_config);
}

const app_id = typeof __app_id !== 'undefined' ? __app_id : 'lebrongames-e58a4';

if (!firebase.apps.length) {
    firebase.initializeApp(firebaseConfig);
}
const db = firebase.firestore();
const auth = firebase.auth();

// --- APP LOGIC ---
const app = {
    state: {
        user: null,
        role: null,
        roomCode: null,
        playerName: null,
        players: [], 
        unsubscribeSession: null,
        unsubscribeResults: null,
        
        // Presence / Heartbeat
        heartbeatInterval: null,
        checkPresenceInterval: null,
        unsubscribePresence: null,
        presenceMap: {},

        // Trivia Flags
        quizQuestions: [],
        currentQIndex: 0,
        score: 0,
        timerInterval: null,
        inGame: false,
        didFinish: false,

        // Chameleon Flags
        chamInterval: null,

        // Guess Flags (Host Local)
        guessP1: null,
        guessP2: null,
        guessSelectedPuzzle: null
    },

    init: async () => {
        auth.onAuthStateChanged((user) => {
            if (user) {
                app.state.user = user;
                app.checkRestoreSession();
            } else {
                if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
                    auth.signInWithCustomToken(__initial_auth_token);
                } else {
                    auth.signInAnonymously().catch(console.error);
                }
            }
        });

        // Try to leave clean on close (not guaranteed on mobile, hence Heartbeat)
        window.addEventListener('pagehide', () => {
            if (app.state.roomCode && app.state.role === 'player') {
                app.leaveRoom();
            }
        });
    },

    // --- RECONNECTION LOGIC ---
    checkRestoreSession: async () => {
        if(!app.state.user) return; // Guard
        const savedCode = sessionStorage.getItem('lebron_room');
        const savedRole = sessionStorage.getItem('lebron_role');
        const savedName = sessionStorage.getItem('lebron_name');

        if (savedCode && savedRole) {
            document.getElementById('reconnect-msg').classList.remove('hidden');
            
            app.state.roomCode = savedCode;
            app.state.role = savedRole;
            if(savedName) app.state.playerName = savedName;

            if (savedRole === 'host') {
                app.setupHostLobby(savedCode); 
            } else {
                app.setupPlayerLobby(savedCode); 
            }
            
            setTimeout(() => {
                document.getElementById('reconnect-msg').classList.add('hidden');
            }, 2000);
        } else {
            app.showView('view-landing');
        }
    },

    // --- UI HELPERS ---
    hideAllViews: () => {
        document.querySelectorAll('section').forEach(el => el.classList.add('hidden'));
    },
    
    showView: (id) => {
        app.hideAllViews();
        document.getElementById(id).classList.remove('hidden');
        document.getElementById('app-container').scrollTop = 0;
    },

    toast: (msg, isError = false) => {
        const t = document.getElementById('toast');
        t.textContent = msg;
        t.className = `absolute top-0 left-0 w-full text-white text-sm py-3 px-4 text-center transform transition-transform duration-300 z-50 shadow-lg font-semibold rounded-t-3xl ${isError ? 'bg-red-500' : 'bg-indigo-600'}`;
        requestAnimationFrame(() => t.classList.remove('-translate-y-full'));
        setTimeout(() => t.classList.add('-translate-y-full'), 3000);
    },

    // --- CORE NAVIGATION ---
    showLanding: () => {
        // Stop all timers to prevent leaks
        if (app.state.timerInterval) clearTimeout(app.state.timerInterval);
        if (app.state.chamInterval) clearInterval(app.state.chamInterval);
        if (app.state.heartbeatInterval) clearInterval(app.state.heartbeatInterval);
        if (app.state.checkPresenceInterval) clearInterval(app.state.checkPresenceInterval);

        if(app.state.unsubscribeSession) app.state.unsubscribeSession();
        if(app.state.unsubscribeResults) app.state.unsubscribeResults();
        if(app.state.unsubscribePresence) app.state.unsubscribePresence();
        
        sessionStorage.removeItem('lebron_room');
        sessionStorage.removeItem('lebron_role');
        sessionStorage.removeItem('lebron_name');
        sessionStorage.removeItem('lebron_quiz_score');
        sessionStorage.removeItem('lebron_quiz_index');

        app.state.roomCode = null;
        app.state.role = null;
        app.state.playerName = null;
        app.state.inGame = false;
        app.state.didFinish = false;
        app.showView('view-landing');
    },

    showAboutDev: () => app.showView('view-about-dev'),

    showHostSetup: () => {
        if (!app.state.user) return app.toast("Connecting to servers...", true);
        app.createRoom();
    },

    showPlayerJoin: () => {
        if (!app.state.user) return app.toast("Connecting to servers...", true);
        app.showView('view-player-join');
    },

    // --- HOST LOGIC ---
    createRoom: async () => {
        app.state.role = 'host';
        const code = Math.random().toString(36).substring(2, 6).toUpperCase();
        app.state.roomCode = code;
        
        sessionStorage.setItem('lebron_room', code);
        sessionStorage.setItem('lebron_role', 'host');

        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(code);

        try {
            await sessionRef.set({
                hostId: app.state.user.uid,
                status: 'lobby',
                createdAt: firebase.firestore.FieldValue.serverTimestamp(),
                players: [],
                chamState: { phase: 'spin', activePlayerName: '?', activePlayerUid: null, activeSubIndex: null },
                guessState: { phase: 'lobby', p1: null, p2: null, winner: null, puzzleImg: null, revealed: false }
            });
            app.setupHostLobby(code);
        } catch (error) {
            console.error("Error creating room:", error);
            app.toast("Failed to create room.", true);
        }
    },

    setupHostLobby: (code) => {
        document.getElementById('host-room-code').textContent = code;
        if(document.querySelectorAll('section:not(.hidden)').length === 0 || !document.getElementById('view-landing').classList.contains('hidden')) {
             app.showView('view-host-lobby');
        }

        // Start Monitoring Ghost Players
        app.monitorPresence(code);

        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(code);

        app.state.unsubscribeSession = sessionRef.onSnapshot((doc) => {
            if (doc.exists) {
                const data = doc.data();
                const players = data.players || [];
                app.state.players = players;
                app.updateHostPlayerList(players);
                
                // AUTO-REDIRECT LOGIC
                if (app.state.role === 'host') {
                    if (data.status === 'playing_chameleon' && document.getElementById('view-game-chameleon').classList.contains('hidden')) {
                        app.setupChameleonHost();
                    } else if (data.status === 'playing_trivia' && document.getElementById('view-leaderboard').classList.contains('hidden')) {
                        app.showLeaderboardHost();
                    } else if (data.status === 'playing_video' && document.getElementById('view-game-video').classList.contains('hidden')) {
                        app.setupVideoGame();
                    } else if (data.status === 'playing_guess') {
                        if (document.getElementById('view-game-guess').classList.contains('hidden')) {
                            app.setupGuessHost();
                        }
                        // MONITOR RPS LOGIC PERSISTENTLY
                        if (data.guessState.phase === 'rps') {
                            app.monitorRPSHost(data.guessState);
                        }
                    } else if (data.status === 'lobby' && document.getElementById('view-host-lobby').classList.contains('hidden')) {
                        app.showView('view-host-lobby');
                    }
                }

            } else {
                app.showLanding();
            }
        });
    },

    // --- HEARTBEAT & PRESENCE (FIX FOR GHOST PLAYERS) ---
    startHeartbeat: (code, uid) => {
        if(app.state.heartbeatInterval) clearInterval(app.state.heartbeatInterval);

        const presenceRef = db.collection('artifacts').doc(app_id)
            .collection('public').doc('data')
            .collection('sessions').doc(code)
            .collection('presence').doc(uid);
        
        const sendPulse = () => {
            presenceRef.set({
                lastSeen: firebase.firestore.FieldValue.serverTimestamp(),
                name: app.state.playerName
            }).catch(e => console.log("Pulse fail", e));
        };
        
        sendPulse(); // Send immediate pulse
        app.state.heartbeatInterval = setInterval(sendPulse, HEARTBEAT_INTERVAL);
    },

    monitorPresence: (code) => {
        if(app.state.checkPresenceInterval) clearInterval(app.state.checkPresenceInterval);
        if(app.state.unsubscribePresence) app.state.unsubscribePresence();

        const presenceRef = db.collection('artifacts').doc(app_id)
             .collection('public').doc('data')
             .collection('sessions').doc(code)
             .collection('presence');

        // Listen to presence updates to maintain a local map of "Last Seen" times
        app.state.unsubscribePresence = presenceRef.onSnapshot(snap => {
            const map = {};
            snap.forEach(doc => {
                const d = doc.data();
                if(d.lastSeen) {
                    // Convert Firestore timestamp to milliseconds
                    const millis = d.lastSeen.toMillis ? d.lastSeen.toMillis() : Date.now();
                    map[doc.id] = millis;
                }
            });
            app.state.presenceMap = map;
        });

        // Periodically check who has timed out
        app.state.checkPresenceInterval = setInterval(() => {
            app.checkDeadPlayers();
        }, 5000); 
    },

    checkDeadPlayers: async () => {
        if(!app.state.players || app.state.players.length === 0) return;
        
        const now = Date.now();
        // Identify players who are in the lobby list BUT haven't sent a pulse recently
        const ghosts = app.state.players.filter(p => {
            const lastSeen = app.state.presenceMap[p.uid];
            // If we have a record and it's too old, they are a ghost.
            // If we don't have a record, we give them a grace period (maybe they just joined)
            if (lastSeen && (now - lastSeen > PRESENCE_TIMEOUT)) return true;
            return false;
        });

        for(const g of ghosts) {
            console.log(`Auto-kicking ghost player: ${g.name}`);
            await app.cleanupPlayer(g.uid, g.name, true);
        }
    },

    // Centralized Cleanup Function (Used by Kick and Leave)
    cleanupPlayer: async (uid, name, isAuto = false) => {
        if(!app.state.roomCode) return;

        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode);
        
        try {
            const batch = db.batch();

            // 1. Remove from Players Array
            batch.update(sessionRef, {
                players: firebase.firestore.FieldValue.arrayRemove({ uid: uid, name: name })
            });

            // 2. Delete Presence Doc (Stop monitoring)
            const presenceRef = sessionRef.collection('presence').doc(uid);
            batch.delete(presenceRef);

            // 3. Delete Results Doc (Clean slate)
            const resultsRef = sessionRef.collection('results').doc(uid);
            batch.delete(resultsRef);

            await batch.commit();

            if(!isAuto) app.toast(isAuto ? `Removed inactive: ${name}` : `Removed: ${name}`);

        } catch(e) { 
            console.error(e);
            // Fallback if batch fails (e.g. docs don't exist)
            await sessionRef.update({
                players: firebase.firestore.FieldValue.arrayRemove({ uid: uid, name: name })
            });
        }
    },

    updateHostPlayerList: (players) => {
        const list = document.getElementById('host-player-list');
        const count = document.getElementById('host-player-count');
        const startBtn = document.getElementById('btn-start-game');

        count.textContent = players.length;
        list.innerHTML = '';

        if (players.length === 0) {
            startBtn.classList.add('btn-disabled');
            list.innerHTML = '<li class="text-white/30 text-center text-sm italic mt-4">Waiting for players...</li>';
        } else {
            startBtn.classList.remove('btn-disabled');
        }

        players.forEach(p => {
            const li = document.createElement('li');
            li.className = "flex items-center justify-between bg-white/5 p-2 rounded-lg animate-fade-in border border-white/5 group";
            li.innerHTML = `
                <div class="flex items-center gap-2">
                    <div class="w-6 h-6 rounded-full bg-gradient-to-br from-purple-400 to-indigo-500 flex items-center justify-center text-[10px] font-bold shadow-sm">
                        ${p.name.charAt(0).toUpperCase()}
                    </div>
                    <span class="text-sm font-medium">${p.name}</span>
                </div>
                <button onclick="app.kickPlayer('${p.uid}', '${p.name}')" class="btn-kick text-xs bg-red-500/20 text-red-300 hover:bg-red-500 hover:text-white px-2 py-1 rounded transition-colors" title="Kick Player">✕</button>
            `;
            list.appendChild(li);
        });
    },

    kickPlayer: async (uid, name) => {
        if(!confirm(`Kick ${name} from the lobby?`)) return;
        await app.cleanupPlayer(uid, name);
    },

    // --- GAME LOGIC (Continued) ---

    monitorRPSHost: (gs) => {
        // Ensure UI is in monitor mode
        if(document.getElementById('guess-host-monitor').classList.contains('hidden')) {
             document.getElementById('guess-host-setup').classList.add('hidden');
             document.getElementById('guess-host-monitor').classList.remove('hidden');
        }
        
        document.getElementById('guess-monitor-p1-name').textContent = gs.p1.name;
        document.getElementById('guess-monitor-p2-name').textContent = gs.p2.name;
        document.getElementById('guess-monitor-p1-move').textContent = gs.p1.move ? "✅" : "⏳";
        document.getElementById('guess-monitor-p2-move').textContent = gs.p2.move ? "✅" : "⏳";
        
        // Resolve if both moved
        if (gs.p1.move && gs.p2.move) {
            const sessionRef = db.collection('artifacts').doc(app_id)
                                .collection('public').doc('data')
                                .collection('sessions').doc(app.state.roomCode);
            app.resolveRPS(gs.p1, gs.p2, sessionRef);
        }
    },

    startGame: async () => {
        if (app.state.players.length < 1) return app.toast("Need at least 1 player to start!", true);

        const game = document.getElementById('game-selector').value;
        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode);
        
        if (game === 'trivia') {
            await app.cleanupSubCollection('results');
            await sessionRef.update({ status: 'playing_trivia' });
            document.getElementById('leaderboard-title').textContent = "LIVE STANDINGS";
            document.getElementById('leaderboard-subtitle').textContent = "Game in Progress...";
            app.showLeaderboardHost();
        } else if (game === 'chameleon') {
            await sessionRef.update({ 
                status: 'playing_chameleon',
                chamState: { phase: 'spin', activePlayerName: '?', activePlayerUid: null, activeSubIndex: null }
            });
            app.setupChameleonHost();
        } else if (game === 'video') {
            await sessionRef.update({ status: 'playing_video' });
            app.setupVideoGame();
        } else if (game === 'guess') {
            await sessionRef.update({ 
                status: 'playing_guess',
                guessState: { phase: 'lobby', p1: null, p2: null, winner: null, puzzleImg: null, revealed: false }
            });
            app.setupGuessHost();
        }
    },

    cleanupSubCollection: async (subName) => {
        const ref = db.collection('artifacts').doc(app_id)
                      .collection('public').doc('data')
                      .collection('sessions').doc(app.state.roomCode)
                      .collection(subName);
        try {
            const snap = await ref.get();
            const batch = db.batch();
            snap.docs.forEach(doc => batch.delete(doc.ref));
            await batch.commit();
        } catch (e) {}
    },

    endSession: async () => {
        if(!confirm("End game and kick all players?")) return;
        const code = app.state.roomCode;
        if(code) {
            try {
                // Stop monitoring
                if(app.state.checkPresenceInterval) clearInterval(app.state.checkPresenceInterval);

                await app.cleanupSubCollection('results');
                await app.cleanupSubCollection('presence'); // Clean heartbeat data
                
                await db.collection('artifacts').doc(app_id)
                        .collection('public').doc('data')
                        .collection('sessions').doc(code).delete();
                app.showLanding();
            } catch(e) { app.toast("Error ending session", true); }
        }
    },

    copyCode: () => {
        const code = app.state.roomCode;
        if(code) {
            const temp = document.createElement('input');
            document.body.appendChild(temp);
            temp.value = code;
            temp.select();
            document.execCommand('copy');
            document.body.removeChild(temp);
            app.toast("Code copied!");
        }
    },

    // --- PLAYER LOGIC ---
    joinRoom: async () => {
        if(!app.state.user) return app.toast("Wait for connection...");
        const codeInput = document.getElementById('player-code-input');
        const nameInput = document.getElementById('player-name-input');
        const code = codeInput.value.trim().toUpperCase();
        const name = nameInput.value.trim();

        if (code.length !== 4) return app.toast("Invalid Code", true);
        if (name.length < 1) return app.toast("Enter a name", true);

        sessionStorage.removeItem('lebron_quiz_score');
        sessionStorage.removeItem('lebron_quiz_index');

        app.state.role = 'player';
        app.state.roomCode = code;
        app.state.playerName = name;

        sessionStorage.setItem('lebron_room', code);
        sessionStorage.setItem('lebron_role', 'player');
        sessionStorage.setItem('lebron_name', name);

        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(code);

        try {
            const doc = await sessionRef.get();
            if (!doc.exists) return app.toast("Room not found!", true);
            const currentPlayers = doc.data().players || [];
            const exists = currentPlayers.some(p => p.uid === app.state.user.uid);
            
            if (doc.data().status !== 'lobby' && !exists) return app.toast("Game already in progress!", true);

            const playerData = { uid: app.state.user.uid, name: name };
            if(!exists) {
                 await sessionRef.update({
                    players: firebase.firestore.FieldValue.arrayUnion(playerData)
                });
            }
            app.setupPlayerLobby(code);
        } catch (error) { app.toast("Could not join room.", true); }
    },

    setupPlayerLobby: (code) => {
        if(app.state.roomCode !== code) return;
        if(document.getElementById('view-player-lobby').classList.contains('hidden') && !app.state.inGame) {
             app.showView('view-player-lobby');
        }

        // START HEARTBEAT
        if(app.state.user) app.startHeartbeat(code, app.state.user.uid);

        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(code);

        app.state.unsubscribeSession = sessionRef.onSnapshot((doc) => {
            if (!doc.exists) {
                app.toast("Host ended the session.", true);
                app.showLanding();
                return;
            }

            const data = doc.data();
            app.state.players = data.players || [];
            const amIStillThere = app.state.players.find(p => p.uid === app.state.user.uid);
            
            if (!amIStillThere) {
                app.toast("You were disconnected or kicked.");
                app.showLanding();
                return;
            }

            // Lobby UI
            const container = document.getElementById('player-lobby-list');
            container.innerHTML = '';
            app.state.players.forEach(p => {
                const chip = document.createElement('div');
                chip.className = "px-3 py-1 bg-purple-500/20 rounded-full text-xs text-purple-200 border border-purple-500/30 flex items-center gap-1";
                chip.textContent = p.name;
                container.appendChild(chip);
            });

            // Game Transition Logic
            if (data.status === 'playing_trivia') {
                if(!app.state.inGame && !app.state.didFinish) app.startTriviaGameLocal();
            } else if (data.status === 'playing_chameleon') {
                app.renderChameleonPlayer(data.chamState);
            } else if (data.status === 'playing_video') {
                app.setupVideoGame();
            } else if (data.status === 'playing_guess') {
                app.setupGuessPlayer(data.guessState);
            } else if (data.status === 'lobby') {
                app.state.inGame = false;
                app.state.didFinish = false;
                app.showView('view-player-lobby');
            }
        });
    },

    leaveRoom: async () => {
        if(!confirm("Leave the lobby?")) return;
        const code = app.state.roomCode;
        const name = app.state.playerName;

        if(code && name && app.state.user) {
            await app.cleanupPlayer(app.state.user.uid, name);
        }
        app.showLanding();
    },

    // --- GAME 4: GUESS THE WORD (HOST) ---
    setupGuessHost: () => {
        app.showView('view-game-guess');
        document.getElementById('guess-host-view').classList.remove('hidden');
        document.getElementById('guess-host-view').classList.add('flex');
        document.getElementById('guess-player-view').classList.add('hidden');
        document.getElementById('guess-player-view').classList.remove('flex');
        
        // Reset Monitor view just in case
        document.getElementById('guess-host-setup').classList.remove('hidden');
        document.getElementById('guess-host-monitor').classList.add('hidden');
        document.getElementById('guess-host-puzzle').classList.add('hidden');

        const list = document.getElementById('guess-player-list');
        list.innerHTML = '';
        app.state.players.forEach(p => {
            const btn = document.createElement('button');
            btn.className = "px-3 py-1 bg-slate-700 rounded-full text-xs hover:bg-slate-600 border border-white/10";
            btn.textContent = p.name;
            btn.onclick = () => app.guessHostSelectPlayer(p);
            list.appendChild(btn);
        });

        const puzzleList = document.getElementById('guess-puzzle-selector');
        puzzleList.innerHTML = '';
        GUESS_DATA.forEach(puzzle => {
            const btn = document.createElement('button');
            btn.className = "flex-shrink-0 px-4 py-2 bg-indigo-900/50 border border-indigo-500/30 rounded text-xs text-indigo-200 hover:bg-indigo-800";
            btn.textContent = puzzle.answer;
            btn.onclick = () => {
                 app.state.guessSelectedPuzzle = puzzle;
                 document.getElementById('guess-host-preview').src = puzzle.img;
                 document.getElementById('guess-host-preview').style.display = 'block';
                 document.getElementById('guess-host-preview').classList.remove('opacity-50');
            };
            puzzleList.appendChild(btn);
        });
    },

    guessHostSelectPlayer: (player) => {
        if (app.state.guessP1 && app.state.guessP1.uid === player.uid) {
            // Deselect P1
            app.state.guessP1 = null;
            document.getElementById('guess-slot-1').textContent = "Select P1";
            document.getElementById('guess-slot-1').className = "text-sm text-orange-400 font-bold";
            return;
        }
        if (app.state.guessP2 && app.state.guessP2.uid === player.uid) {
            // Deselect P2
            app.state.guessP2 = null;
            document.getElementById('guess-slot-2').textContent = "Select P2";
            document.getElementById('guess-slot-2').className = "text-sm text-orange-400 font-bold";
            return;
        }

        if (!app.state.guessP1) {
            app.state.guessP1 = player;
            document.getElementById('guess-slot-1').textContent = player.name;
            document.getElementById('guess-slot-1').className = "text-sm text-white font-bold";
        } else if (!app.state.guessP2) {
            app.state.guessP2 = player;
            document.getElementById('guess-slot-2').textContent = player.name;
            document.getElementById('guess-slot-2').className = "text-sm text-white font-bold";
        } else {
            app.toast("Both slots full. Tap a name to deselect.");
        }
    },

    guessStartRPS: async () => {
        if (!app.state.guessP1 || !app.state.guessP2) return app.toast("Select 2 players first!");
        
        document.getElementById('guess-host-setup').classList.add('hidden');
        document.getElementById('guess-host-monitor').classList.remove('hidden');
        document.getElementById('guess-monitor-p1-name').textContent = app.state.guessP1.name;
        document.getElementById('guess-monitor-p2-name').textContent = app.state.guessP2.name;
        document.getElementById('guess-host-result').textContent = "Waiting for moves...";

        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode);
        
        await sessionRef.update({
            'guessState.phase': 'rps',
            'guessState.p1': { uid: app.state.guessP1.uid, name: app.state.guessP1.name, move: null },
            'guessState.p2': { uid: app.state.guessP2.uid, name: app.state.guessP2.name, move: null },
            'guessState.revealed': false,
            'guessState.puzzleImg': null
        });
        
        // Monitoring is now handled by setupHostLobby
    },

    resolveRPS: async (p1, p2, sessionRef) => {
        const map = { 'rock': 0, 'paper': 1, 'scissors': 2 };
        const m1 = map[p1.move];
        const m2 = map[p2.move];
        
        let resultText = "";
        let winner = null;

        if (m1 === m2) {
            resultText = "DRAW! Resetting...";
            document.getElementById('guess-host-result').textContent = resultText;
            
            setTimeout(async () => {
                await sessionRef.update({
                    'guessState.p1.move': null,
                    'guessState.p2.move': null
                });
            }, 2000);
            return;
        }

        if ((m1 === 0 && m2 === 2) || (m1 === 1 && m2 === 0) || (m1 === 2 && m2 === 1)) {
            winner = p1;
        } else {
            winner = p2;
        }

        document.getElementById('guess-host-result').textContent = `${winner.name} Wins!`;
        
        setTimeout(async () => {
            // Update Local State for Step 2
            document.getElementById('guess-host-monitor').classList.add('hidden');
            document.getElementById('guess-host-puzzle').classList.remove('hidden');
            document.getElementById('guess-host-puzzle').classList.add('flex');
            
            await sessionRef.update({
                'guessState.phase': 'puzzle_select',
                'guessState.winner': winner.uid
            });
        }, 2000);
    },

    guessRevealPuzzle: async () => {
        if (!app.state.guessSelectedPuzzle) return app.toast("Select a puzzle first!");
        
        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode);

        await sessionRef.update({
            'guessState.phase': 'puzzle_revealed',
            'guessState.puzzleImg': app.state.guessSelectedPuzzle.img,
            'guessState.revealed': true
        });
    },

    // --- GAME 4: GUESS THE WORD (PLAYER) ---
    setupGuessPlayer: (gs) => {
        app.showView('view-game-guess');
        document.getElementById('guess-host-view').classList.add('hidden');
        document.getElementById('guess-host-view').classList.remove('flex');
        document.getElementById('guess-player-view').classList.remove('hidden');
        document.getElementById('guess-player-view').classList.add('flex');

        const myUid = app.state.user.uid;
        const isContender = (gs.p1?.uid === myUid || gs.p2?.uid === myUid);

        document.getElementById('guess-spectator').classList.add('hidden');
        document.getElementById('guess-combat').classList.add('hidden');
        document.getElementById('guess-puzzle-display').classList.add('hidden');

        if (gs.phase === 'lobby') {
            document.getElementById('guess-spectator').classList.remove('hidden');
            document.getElementById('guess-spectator-msg').textContent = "Host is selecting players...";
        }
        else if (gs.phase === 'rps') {
            if (isContender) {
                document.getElementById('guess-combat').classList.remove('hidden');
                document.getElementById('guess-combat').classList.add('flex');
                
                const myMove = (gs.p1.uid === myUid) ? gs.p1.move : gs.p2.move;
                if (myMove) {
                    document.getElementById('guess-combat-status').textContent = "Move Locked. Waiting...";
                } else {
                    document.getElementById('guess-combat-status').textContent = "Choose your weapon!";
                }
            } else {
                document.getElementById('guess-spectator').classList.remove('hidden');
                document.getElementById('guess-spectator-msg').textContent = `${gs.p1.name} VS ${gs.p2.name}`;
            }
        }
        else if (gs.phase === 'puzzle_select') {
            document.getElementById('guess-puzzle-display').classList.remove('hidden');
            document.getElementById('guess-puzzle-display').classList.add('flex');
            document.getElementById('guess-waiting-reveal').classList.remove('hidden');
            document.getElementById('guess-main-image').src = "";
            document.getElementById('guess-main-image').style.display = 'none';
            // FIX: Ensure error message is hidden when starting new round
            const errEl = document.getElementById('guess-img-error');
            if(errEl) errEl.classList.add('hidden');
        }
        else if (gs.phase === 'puzzle_revealed') {
            document.getElementById('guess-puzzle-display').classList.remove('hidden');
            document.getElementById('guess-puzzle-display').classList.add('flex');
            document.getElementById('guess-waiting-reveal').classList.add('hidden');
            
            // FIX: Reset error state before loading
            const errEl = document.getElementById('guess-img-error');
            if(errEl) errEl.classList.add('hidden');

            document.getElementById('guess-main-image').src = gs.puzzleImg;
            document.getElementById('guess-main-image').style.display = 'block';
        }
    },

    guessSubmitMove: async (move) => {
        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode);
        
        const doc = await sessionRef.get();
        const gs = doc.data().guessState;
        const myUid = app.state.user.uid;
        
        let update = {};
        if (gs.p1.uid === myUid) update['guessState.p1.move'] = move;
        else if (gs.p2.uid === myUid) update['guessState.p2.move'] = move;
        
        await sessionRef.update(update);
        app.toast(`Locked in ${move.toUpperCase()}`);
    },

    // --- TRIVIA GAME ENGINE ---
    startTriviaGameLocal: () => {
        app.state.inGame = true;
        app.state.didFinish = false;
        app.state.quizQuestions = [...QUIZ_DATA].sort(() => Math.random() - 0.5);
        
        const savedScore = sessionStorage.getItem('lebron_quiz_score');
        const savedIndex = sessionStorage.getItem('lebron_quiz_index');
        
        if (savedScore !== null) app.state.score = parseInt(savedScore);
        else app.state.score = 0;
        
        if (savedIndex !== null) app.state.currentQIndex = parseInt(savedIndex);
        else app.state.currentQIndex = 0;

        app.showView('view-game-quiz');
        app.renderQuestion();
    },

    renderQuestion: () => {
        const qIndex = app.state.currentQIndex;
        if (qIndex >= app.state.quizQuestions.length) {
            app.finishTrivia();
            return;
        }

        sessionStorage.setItem('lebron_quiz_index', qIndex);
        sessionStorage.setItem('lebron_quiz_score', app.state.score);

        const qData = app.state.quizQuestions[qIndex];
        document.getElementById('quiz-current-num').textContent = qIndex + 1;
        document.getElementById('quiz-current-score').textContent = app.state.score;
        document.getElementById('quiz-question-text').textContent = qData.q;

        const container = document.getElementById('quiz-options-container');
        container.innerHTML = '';
        
        qData.options.forEach((opt, idx) => {
            const btn = document.createElement('button');
            btn.className = "option-btn w-full p-4 rounded-xl text-left text-sm font-semibold text-white/90";
            btn.textContent = opt;
            btn.onclick = () => app.handleAnswer(idx, btn);
            container.appendChild(btn);
        });

        const bar = document.getElementById('quiz-timer-bar');
        // Force Reflow for Animation Reset
        bar.style.transition = 'none';
        bar.style.width = '100%';
        bar.offsetHeight; // trigger reflow
        
        setTimeout(() => {
            bar.style.transition = 'width 30s linear';
            bar.style.width = '0%';
        }, 100);

        if(app.state.timerInterval) clearTimeout(app.state.timerInterval);
        app.state.timerInterval = setTimeout(() => { app.handleAnswer(-1, null); }, 30000);
    },

    handleAnswer: (selectedIndex, btnElement) => {
        clearTimeout(app.state.timerInterval);
        const bar = document.getElementById('quiz-timer-bar');
        bar.style.transition = 'none';
        
        const qData = app.state.quizQuestions[app.state.currentQIndex];
        const isCorrect = selectedIndex === qData.answer;
        const feedback = document.getElementById('quiz-feedback');
        const buttons = document.querySelectorAll('.option-btn');

        feedback.style.opacity = '1';
        buttons.forEach(b => b.disabled = true);

        if (isCorrect) {
            app.state.score++;
            if(btnElement) btnElement.classList.add('correct');
            feedback.textContent = "CORRECT!";
            feedback.className = "text-center h-6 text-sm font-bold tracking-wide transition-opacity mt-4 text-green-400";
        } else {
            if(btnElement) btnElement.classList.add('wrong');
            if(selectedIndex !== -1) buttons[qData.answer].classList.add('correct');
            feedback.textContent = "WRONG!";
            feedback.className = "text-center h-6 text-sm font-bold tracking-wide transition-opacity mt-4 text-red-400";
        }
        
        sessionStorage.setItem('lebron_quiz_score', app.state.score);

        setTimeout(() => {
            feedback.style.opacity = '0';
            app.state.currentQIndex++;
            app.renderQuestion();
        }, 1500);
    },

    finishTrivia: async () => {
        app.state.inGame = false;
        app.state.didFinish = true;
        app.toast("Quiz Complete! Submitting...");
        
        const resultsRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode)
                            .collection('results').doc(app.state.user.uid);
        await resultsRef.set({
            name: app.state.playerName,
            score: app.state.score,
            timestamp: firebase.firestore.FieldValue.serverTimestamp()
        });

        document.getElementById('leaderboard-title').textContent = "GAME OVER";
        document.getElementById('leaderboard-subtitle').textContent = "Final Standings";
        app.showLeaderboardPlayer();
    },

    // --- LEADERBOARD LOGIC ---
    showLeaderboardHost: () => {
        app.showView('view-leaderboard');
        document.getElementById('host-controls-end').classList.remove('hidden');
        document.getElementById('player-controls-end').classList.add('hidden');
        app.listenToResults();
    },

    showLeaderboardPlayer: () => {
        app.showView('view-leaderboard');
        document.getElementById('host-controls-end').classList.add('hidden');
        document.getElementById('player-controls-end').classList.remove('hidden');
        app.listenToResults();
    },

    listenToResults: () => {
        if(app.state.unsubscribeResults) app.state.unsubscribeResults();

        const resultsRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode)
                            .collection('results')
                            .orderBy('score', 'desc');

        app.state.unsubscribeResults = resultsRef.onSnapshot(snapshot => {
            const list = document.getElementById('leaderboard-list');
            list.innerHTML = '';
            
            if(snapshot.empty) {
                list.innerHTML = '<div class="p-8 text-white/20 text-sm">Waiting for results...</div>';
                return;
            }

            let rank = 1;
            snapshot.forEach(doc => {
                const d = doc.data();
                const isMe = (app.state.role === 'player' && doc.id === app.state.user.uid);
                const row = document.createElement('div');
                row.className = `grid grid-cols-3 p-4 border-b border-white/5 items-center ${isMe ? 'bg-purple-500/20' : ''}`;
                row.innerHTML = `
                    <div class="text-left pl-2 font-mono font-bold text-yellow-500">#${rank}</div>
                    <div class="font-semibold truncate ${isMe ? 'text-purple-300' : 'text-white'}">${d.name} ${isMe ? '(You)' : ''}</div>
                    <div class="text-right pr-2 font-mono font-bold text-white">${d.score}</div>
                `;
                list.appendChild(row);
                rank++;
            });
        });
    },

    // --- SOCIAL CHAMELEON LOGIC ---
    setupChameleonHost: () => {
        app.showView('view-game-chameleon');
        document.getElementById('cham-host-controls').classList.remove('hidden');
        document.getElementById('cham-player-wait').classList.add('hidden');
        
        // Get current state from db? We rely on previous Snapshot, but we can init UI
        app.chamRenderSharedUI('host', { phase: 'spin' }); 
    },

    chamSpinWheel: async () => {
        if(app.state.players.length === 0) return app.toast("No players!", true);
        
        const spinBtn = document.getElementById('btn-cham-spin');
        spinBtn.disabled = true;
        spinBtn.innerText = "SPINNING...";
        
        const spinnerEl = document.getElementById('cham-spinner-name');
        let count = 0;
        
        app.state.chamInterval = setInterval(() => {
            spinnerEl.innerText = app.state.players[count % app.state.players.length].name;
            count++;
        }, 100);

        const winnerIndex = Math.floor(Math.random() * app.state.players.length);
        const winner = app.state.players[winnerIndex];

        setTimeout(async () => {
            clearInterval(app.state.chamInterval);
            spinnerEl.innerText = winner.name;
            
            const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode);
                            
            await sessionRef.update({
                'chamState.phase': 'select',
                'chamState.activePlayerUid': winner.uid,
                'chamState.activePlayerName': winner.name,
                'chamState.activeSubIndex': null
            });

            spinBtn.disabled = false;
            spinBtn.innerText = "SPIN THE WHEEL";
        }, 2000);
    },

    chamSelectSub: async (subIndex, btnElement) => {
        if(btnElement) {
            btnElement.innerHTML = `<span class="animate-pulse">Selecting...</span>`;
            btnElement.disabled = true;
        }

        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode);
        
        try {
            await sessionRef.update({
                'chamState.phase': 'act',
                'chamState.activeSubIndex': subIndex
            });
        } catch(e) {
            console.error(e);
            app.toast("Connection Error. Try again.", true);
            if(btnElement) btnElement.disabled = false;
        }
    },

    chamJudge: async (approved) => {
        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode);

        const doc = await sessionRef.get();
        const chamState = doc.data()?.chamState || {};

        if (approved && chamState.activePlayerUid) {
            const resultsRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode)
                            .collection('results').doc(chamState.activePlayerUid);
            
            const rDoc = await resultsRef.get();
            let currentScore = 0;
            if(rDoc.exists) currentScore = rDoc.data().score || 0;
            
            await resultsRef.set({
                name: chamState.activePlayerName,
                score: currentScore + 100
            }, { merge: true });
            
            app.toast(`Awarded 100 points to ${chamState.activePlayerName}!`);
        }

        await sessionRef.update({
            'chamState.phase': 'spin',
            'chamState.activePlayerName': '?',
            'chamState.activePlayerUid': null,
            'chamState.activeSubIndex': null
        });
    },

    renderChameleonPlayer: (chamState) => {
        if(!chamState) return;
        app.showView('view-game-chameleon');
        document.getElementById('cham-host-controls').classList.add('hidden');
        document.getElementById('cham-player-wait').classList.remove('hidden');
        app.chamRenderSharedUI('player', chamState);
    },

    chamRenderSharedUI: (role, state) => {
        if(!state) return;
        
        const spinnerContainer = document.getElementById('cham-spinner-container');
        const scenarioCard = document.getElementById('cham-scenario-card');
        const subCard = document.getElementById('cham-sub-card');
        const statusBar = document.getElementById('cham-status-bar');
        const spinnerName = document.getElementById('cham-spinner-name');
        const spinnerText = document.getElementById('cham-spinner-text');
        const hostControls = document.getElementById('cham-host-controls');

        const btnSpin = document.getElementById('btn-cham-spin');
        const selectContainer = document.getElementById('cham-select-container');
        const judgeContainer = document.getElementById('cham-judge-container');
        const waitMsg = document.getElementById('cham-player-wait');

        if (state.phase === 'spin') {
            statusBar.innerText = "Phase: Selection";
            spinnerContainer.classList.remove('hidden');
            scenarioCard.classList.add('hidden');
            subCard.classList.add('hidden');
            
            spinnerName.innerText = state.activePlayerName || '?';
            spinnerText.innerText = "Selecting next player...";

            if (role === 'host') {
                hostControls.classList.remove('hidden');
                btnSpin.classList.remove('hidden');
                selectContainer.classList.add('hidden');
                judgeContainer.classList.add('hidden');
            } else {
                waitMsg.innerText = "Host is spinning the wheel...";
            }
        }
        else if (state.phase === 'select') {
            statusBar.innerText = `Player: ${state.activePlayerName}`;
            spinnerContainer.classList.add('hidden');
            scenarioCard.classList.remove('hidden');
            subCard.classList.add('hidden');
            
            const data = CHAMELEON_DATA[0];
            document.getElementById('cham-scenario-text').innerText = `"${data.scenario}"`;

            if (role === 'host') {
                hostControls.classList.remove('hidden');
                btnSpin.classList.add('hidden');
                selectContainer.classList.remove('hidden');
                judgeContainer.classList.add('hidden');

                const optionsList = document.getElementById('cham-options-list');
                optionsList.innerHTML = '';
                data.subs.forEach((sub, idx) => {
                    const btn = document.createElement('button');
                    btn.className = "w-full text-left bg-slate-700 hover:bg-slate-600 p-3 rounded-lg text-sm flex justify-between items-center transition-colors";
                    btn.innerHTML = `<span>${sub.target}</span> <span class="text-xs text-indigo-300 bg-black/20 px-2 py-1 rounded">${sub.style}</span>`;
                    btn.onclick = function() { app.chamSelectSub(idx, this); };
                    optionsList.appendChild(btn);
                });
            } else {
                const isMe = state.activePlayerUid === app.state.user.uid;
                waitMsg.innerText = isMe ? "Host is picking a scenario for YOU..." : `Host is picking a scenario for ${state.activePlayerName}...`;
            }
        }
        else if (state.phase === 'act') {
            statusBar.innerText = "Phase: Performance";
            spinnerContainer.classList.add('hidden');
            scenarioCard.classList.remove('hidden');
            subCard.classList.remove('hidden');

            const data = CHAMELEON_DATA[0];
            const sub = data.subs[state.activeSubIndex || 0];
            document.getElementById('cham-sub-target').innerText = `To: ${sub.target}`;
            document.getElementById('cham-sub-style').innerText = sub.style;
            document.getElementById('cham-sub-goal').innerText = sub.goal;

            const isMe = (state.activePlayerUid === app.state.user.uid);

            if (role === 'host') {
                hostControls.classList.remove('hidden');
                btnSpin.classList.add('hidden');
                selectContainer.classList.add('hidden');
                judgeContainer.classList.remove('hidden');
            } else {
                if (isMe) {
                    waitMsg.innerHTML = `<span class="text-green-400 font-bold text-lg animate-pulse">IT'S YOUR TURN!</span><br>Stand up and act out the scenario above.`;
                } else {
                    waitMsg.innerText = `${state.activePlayerName} is acting... watch closely!`;
                }
            }
        }
    },

    setupVideoGame: () => {
        app.showView('view-game-video');
        
        if (app.state.role === 'host') {
            document.getElementById('video-host-view').classList.remove('hidden');
            document.getElementById('video-host-view').classList.add('flex');
            document.getElementById('video-player-view').classList.add('hidden');
            document.getElementById('video-player-view').classList.remove('flex');
        } else {
            document.getElementById('video-host-view').classList.add('hidden');
            document.getElementById('video-host-view').classList.remove('flex');
            document.getElementById('video-player-view').classList.remove('hidden');
            document.getElementById('video-player-view').classList.add('flex');
        }
    },

    resetToLobby: async () => {
        if (app.state.timerInterval) clearTimeout(app.state.timerInterval);
        if (app.state.chamInterval) clearInterval(app.state.chamInterval);

        const sessionRef = db.collection('artifacts').doc(app_id)
                            .collection('public').doc('data')
                            .collection('sessions').doc(app.state.roomCode);
        
        sessionStorage.removeItem('lebron_quiz_score');
        sessionStorage.removeItem('lebron_quiz_index');

        await sessionRef.update({ 
            status: 'lobby',
            chamState: { phase: 'spin', activePlayerName: '?', activePlayerUid: null, activeSubIndex: null },
            guessState: { phase: 'lobby', p1: null, p2: null, winner: null, puzzleImg: null, revealed: false }
        });
    }
};

// Explicitly attach app to window for inline handlers to work robustly
window.app = app;
app.init();