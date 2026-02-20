// Toggle to use server-side Apps Script API or local static JSON + localStorage
const USE_SERVER = false;

// Participant list (loaded from data/participants.json when not using server)
let participants = [];

// Utility: load participants from local JSON file
async function loadParticipants() {
    try {
        const res = await fetch('data/participants.json');
        if (!res.ok) throw new Error('Failed to fetch participants.json');
        participants = await res.json();
    } catch (e) {
        console.error('Could not load participants.json, falling back to built-in list', e);
        // Fallback minimal data
        participants = [
            { id: 1, name: 'Alex Rivera', category: 'Mr', college: 'School of Design', image: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?auto=format&fit=crop&q=80&w=600', motto: 'Style is a reflection of your attitude and your personality.', talent: 'Electric Guitar Solo', fact: 'I have a collection of over 50 vintage watches.' },
            { id: 2, name: 'Sophia Chen', category: 'Miss', college: 'Department of Arts', image: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&q=80&w=600', motto: 'Confidence is the best outfit. Rock it and own it.', talent: 'Classical Fusion Dance', fact: 'I can solve a Rubik\'s cube in under 40 seconds.' }
        ];
    }
}

// Local marks storage helpers (used when USE_SERVER === false)
function loadLocalMarks() {
    const stored = localStorage.getItem('celestia_marks');
    if (stored) {
        try { currentMarks = JSON.parse(stored); } catch (e) { currentMarks = {}; }
    } else {
        currentMarks = {};
    }
}

function saveLocalMarks() {
    localStorage.setItem('celestia_marks', JSON.stringify(currentMarks));
}

// Per-judge marks (kept separate so each judge's votes can be saved)
function getJudgeMarks() {
    if (!currentJudge) return {};
    const key = `celestia_judge_${currentJudge}`;
    try { return JSON.parse(localStorage.getItem(key) || '{}'); } catch (e) { return {}; }
}

function saveJudgeMark(participantId, score) {
    if (!currentJudge) return;
    const key = `celestia_judge_${currentJudge}`;
    const marks = getJudgeMarks();
    marks[participantId] = score;
    localStorage.setItem(key, JSON.stringify(marks));
}

// Recompute aggregated marks from all stored judges
function recomputeAggregates() {
    const aggregated = {};
    // find all keys in localStorage starting with celestia_judge_
    Object.keys(localStorage).forEach(k => {
        if (!k.startsWith('celestia_judge_')) return;
        try {
            const jm = JSON.parse(localStorage.getItem(k) || '{}');
            Object.entries(jm).forEach(([pid, score]) => {
                const id = parseInt(pid);
                if (!aggregated[id]) aggregated[id] = { total: 0, sum: 0 };
                aggregated[id].total += 1;
                aggregated[id].sum += Number(score);
            });
        } catch (e) {}
    });
    // convert to expected shape
    Object.entries(aggregated).forEach(([pid, data]) => {
        currentMarks[pid] = { average: (data.sum / data.total), total: data.total };
    });
    saveLocalMarks();
}

// --- MARKING SYSTEM VARIABLES ---
let currentJudge = null;
let currentMarks = {};
let currentParticipantMarking = null;

const grid = document.getElementById('participant-grid');
const modal = document.getElementById('modal');
const judgePanel = document.getElementById('judge-panel');
const markSection = document.getElementById('mark-section');
const judgeDashboard = document.getElementById('judge-dashboard');

// --- AUTO-REFRESH MARKS EVERY 3 SECONDS ---
function startAutoRefresh() {
    setInterval(() => {
        if (currentJudge) {
            if (USE_SERVER) fetchAndDisplayMarks();
            else { recomputeAggregates(); if (grid && grid.innerHTML) { displayParticipants(filterCurrentCategory()); } }
        }
    }, 3000); // Auto-refresh every 3 seconds
}

// --- FETCH MARKS FROM SERVER ---
function fetchAndDisplayMarks() {
    if (USE_SERVER) {
        google.script.run.withSuccessHandler(function(result) {
            if (result.success) {
                currentMarks = result.marks;
                if (grid.innerHTML.length > 0 && grid.parentElement.style.display !== 'none') {
                    const filtered = filterCurrentCategory();
                    displayParticipants(filtered);
                }
                if (!judgeDashboard.classList.contains('hidden')) updateDashboard();
            }
        }).apiGetMarks();
    } else {
        // Local mode: recompute aggregated marks from per-judge keys
        recomputeAggregates();
        if (grid.innerHTML.length > 0 && grid.parentElement.style.display !== 'none') {
            const filtered = filterCurrentCategory();
            displayParticipants(filtered);
        }
        if (!judgeDashboard.classList.contains('hidden')) updateDashboard();
    }
}

// --- JUDGE LOGIN SYSTEM ---
function toggleJudgePanel() {
    judgePanel.classList.toggle('hidden');
}

function judgeLogin() {
    const username = document.getElementById('judge-username').value;
    const password = document.getElementById('judge-password').value;
    const statusEl = document.getElementById('judge-status');

    if (!username || !password) {
        statusEl.textContent = '⚠️ Enter username and password';
        statusEl.style.color = '#ff4757';
        return;
    }

    if (USE_SERVER) {
        google.script.run.withSuccessHandler(function(result) {
            if (result.success) {
                currentJudge = result.judgeId;
                statusEl.innerHTML = `✅ Logged in as <strong>${result.judgeId}</strong>`;
                statusEl.style.color = '#2ed573';
                document.querySelector('.judge-form').style.display = 'none';
                document.querySelector('.judge-btn-logout').classList.remove('hidden');
                judgeDashboard.classList.remove('hidden');
                grid.parentElement.style.display = 'none';
                document.querySelector('.filter-section').style.display = 'none';
                startAutoRefresh();
                google.script.run.withSuccessHandler(function(markResult) {
                    if (markResult.success) {
                        currentMarks = markResult.marks;
                        updateDashboard();
                    }
                }).apiGetMarksForJudge(currentJudge);
            } else {
                statusEl.textContent = '❌ ' + result.message;
                statusEl.style.color = '#ff4757';
            }
        }).apiAuthenticateJudge(username, password);
    } else {
        // Local authentication: accept any username/password and store judge id
        currentJudge = username;
        statusEl.innerHTML = `✅ Logged in as <strong>${currentJudge}</strong>`;
        statusEl.style.color = '#2ed573';
        document.querySelector('.judge-form').style.display = 'none';
        document.querySelector('.judge-btn-logout').classList.remove('hidden');
        judgeDashboard.classList.remove('hidden');
        grid.parentElement.style.display = 'none';
        document.querySelector('.filter-section').style.display = 'none';
        // Load marks and start auto-refresh
        recomputeAggregates();
        startAutoRefresh();
        updateDashboard();
    }
}

function judgeLogout() {
    currentJudge = null;
    currentMarks = {};
    currentParticipantMarking = null;
    
    // Show login form, hide logout button
    document.querySelector('.judge-form').style.display = 'flex';
    document.querySelector('.judge-btn-logout').classList.add('hidden');
    document.getElementById('judge-username').value = '';
    document.getElementById('judge-password').value = '';
    
    const statusEl = document.getElementById('judge-status');
    statusEl.textContent = 'Logged out';
    statusEl.style.color = '#7a8899';
    
    // Hide marking section & dashboard, show gallery
    markSection.classList.add('hidden');
    judgeDashboard.classList.add('hidden');
    grid.parentElement.style.display = 'block';
    document.querySelector('.filter-section').style.display = 'block';
    
    // Refresh display
    displayParticipants(participants);
    
    // Close judge panel
    judgePanel.classList.add('hidden');
}

// --- TRACK CURRENT FILTER CATEGORY ---
let currentFilterCategory = 'all';

function filterCurrentCategory() {
    return currentFilterCategory === 'all' ? participants : participants.filter(p => p.category === currentFilterCategory);
}

// Render Cards with Score Badges
function displayParticipants(data) {
    grid.innerHTML = data.map(person => {
        const scoreData = currentMarks[person.id];
        const scoreHTML = scoreData ? 
            `<div class="score-badge">
                <div class="avg">${scoreData.average}</div>
                <div class="count">${scoreData.total} votes</div>
            </div>` : '';
        
        return `
            <div class="card" onclick="openModal(${person.id})">
                <img src="${person.image}" class="card-img" alt="${person.name}">
                ${scoreHTML}
                <div class="card-info">
                    <h3>${person.name}</h3>
                    <p>${person.college}</p>
                </div>
            </div>
        `;
    }).join('');
}

// Filter Logic
function filterParticipants(cat) {
    currentFilterCategory = cat;
    const filtered = filterCurrentCategory();
    displayParticipants(filtered);
    
    // Update active button state
    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.classList.toggle('active', btn.innerText.includes(cat) || (cat==='all' && btn.innerText==='All'));
    });
}

// Modal Logic with Marking Support
function openModal(id) {
    const p = participants.find(item => item.id === id);
    const body = document.getElementById('modal-body');
    const scoreData = currentMarks[id];
    const scoreInfo = scoreData ? 
        `<div class="score-info"><p><strong>Current Average Score:</strong> <span style="font-size: 1.3em; color: var(--gold-primary);">${scoreData.average}</span>/10</p><p style="font-size: 12px; margin-top: 5px;">From ${scoreData.total} judges</p></div>` : 
        '<p style="color: var(--text-tertiary);">No scores yet</p>';
    
    body.innerHTML = `
        <img src="${p.image}" alt="${p.name}">
        <div class="modal-details">
            <h2>${p.name}</h2>
            <p style="margin-bottom: var(--spacing-lg); font-weight: 600; color: var(--text-secondary);">${p.college}</p>
            <div style="border-top: 1px solid var(--glass-lighter); padding-top: var(--spacing-lg); margin-top: var(--spacing-lg);">
                <p><strong>Fashion Motto:</strong></p>
                <p style="color: var(--text-tertiary); margin-bottom: var(--spacing-lg);"><em>"${p.motto}"</em></p>
                <p><strong>Talent Showcase:</strong></p>
                <p style="color: var(--text-tertiary); margin-bottom: var(--spacing-lg);">${p.talent}</p>
                <p><strong>Fun Fact:</strong></p>
                <p style="color: var(--text-tertiary); margin-bottom: var(--spacing-lg);">${p.fact}</p>
            </div>
            ${scoreInfo}
        </div>
    `;
    
    // Show marking section only if judge is logged in
    if (currentJudge) {
        currentParticipantMarking = id;
        markSection.classList.remove('hidden');
        document.getElementById('score-input').value = currentMarks[id] ? currentMarks[id] : 5;
        updateScoreDisplay();
    } else {
        markSection.classList.add('hidden');
    }
    
    modal.classList.add('active');
}

function closeModal() { 
    modal.classList.remove('active');
    currentParticipantMarking = null;
}

// Update score display dynamically
const scoreSlider = document.getElementById('score-input');
if (scoreSlider) {
    scoreSlider.addEventListener('input', updateScoreDisplay);
}

function updateScoreDisplay() {
    const value = document.getElementById('score-input').value;
    document.getElementById('score-display').textContent = value;
}

// Submit Mark
function submitMark() {
    if (!currentJudge || !currentParticipantMarking) {
        alert('Please login first');
        return;
    }
    
    const score = document.getElementById('score-input').value;
    const submitBtn = document.querySelector('.submit-mark-btn');
    submitBtn.textContent = 'Submitting...';
    submitBtn.disabled = true;
    
    if (USE_SERVER) {
        google.script.run.withSuccessHandler(function(result) {
            if (result.success) {
                submitBtn.textContent = '✅ Submitted!';
                setTimeout(() => {
                    submitBtn.textContent = 'Submit Mark';
                    submitBtn.disabled = false;
                    fetchAndDisplayMarks();
                    updateDashboard();
                    setTimeout(() => closeModal(), 1000);
                }, 1500);
            } else {
                alert('Error: ' + result.message);
                submitBtn.textContent = 'Submit Mark';
                submitBtn.disabled = false;
            }
        }).apiSaveMark(currentParticipantMarking, currentJudge, parseInt(score));
    } else {
        // Local mode: save per-judge mark and recompute aggregates
        saveJudgeMark(currentParticipantMarking, parseInt(score));
        recomputeAggregates();
        submitBtn.textContent = '✅ Submitted!';
        setTimeout(() => {
            submitBtn.textContent = 'Submit Mark';
            submitBtn.disabled = false;
            displayParticipants(filterCurrentCategory());
            updateDashboard();
            setTimeout(() => closeModal(), 800);
        }, 600);
    }
}

// --- DASHBOARD FUNCTIONS ---
function updateDashboard() {
    updateLeaderboard();
    updateQuickScore();
    updateJudgeVotes();
    updateStatistics();
}

function updateLeaderboard() {
    const leaderboardList = document.getElementById('leaderboard-list');
    
    // Create array of participants with scores
    const rankings = participants.map(p => ({
        id: p.id,
        name: p.name,
        average: currentMarks[p.id] ? parseFloat(currentMarks[p.id].average) : 0,
        votes: currentMarks[p.id] ? currentMarks[p.id].total : 0
    })).sort((a, b) => b.average - a.average);
    
    leaderboardList.innerHTML = rankings.map((rank, index) => `
        <div class="leaderboard-item">
            <span class="leaderboard-rank">#${index + 1}</span>
            <span class="leaderboard-name">${rank.name}</span>
            <span class="leaderboard-score">${rank.average.toFixed(1)} (${rank.votes})</span>
        </div>
    `).join('');
}

function updateQuickScore() {
    const quickScoreList = document.getElementById('quick-score-list');
    
    quickScoreList.innerHTML = participants.map(p => `
        <div class="quick-score-item" onclick="quickScore(${p.id})">
            <span class="quick-score-name">${p.name}</span>
            <button class="quick-score-btn" onclick="event.stopPropagation(); quickScore(${p.id})">
                ${currentMarks[p.id] ? '✎ Edit' : '+ Score'}
            </button>
        </div>
    `).join('');
}

function updateJudgeVotes() {
    const judgeVotesList = document.getElementById('judge-votes-list');
    
    const myVotes = Object.entries(currentMarks).map(([id, score]) => {
        const participant = participants.find(p => p.id == id);
        return {
            id: id,
            name: participant ? participant.name : 'Unknown',
            score: typeof score === 'number' ? score : score
        };
    });
    
    if (myVotes.length === 0) {
        judgeVotesList.innerHTML = '<p style="color: #888;">You haven\'t voted yet</p>';
    } else {
        judgeVotesList.innerHTML = myVotes.map(vote => `
            <div class="vote-item">
                <span class="vote-item-name">${vote.name}</span>
                <span class="vote-item-score">${vote.score}/10</span>
            </div>
        `).join('');
    }
}

function updateStatistics() {
    const totalParticipants = participants.length;
    const myVoteCount = Object.keys(currentMarks).length;
    const remaining = totalParticipants - myVoteCount;
    
    document.getElementById('stat-total').textContent = totalParticipants;
    document.getElementById('stat-votes').textContent = myVoteCount;
    document.getElementById('stat-remaining').textContent = remaining;
}

function quickScore(participantId) {
    closeModal();
    openModal(participantId);
}

function backToGallery() {
    judgeDashboard.classList.add('hidden');
    grid.parentElement.style.display = 'block';
    document.querySelector('.filter-section').style.display = 'block';
}

// Initial Load
(async function init() {
    if (!USE_SERVER) await loadParticipants();
    displayParticipants(participants);
    if (USE_SERVER) fetchAndDisplayMarks(); else { recomputeAggregates(); displayParticipants(participants); }
})();