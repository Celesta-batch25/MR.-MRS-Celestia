/* ================== JUDGE DASHBOARD SCRIPT ================== */

// Global Variables
let currentJudge = null;
let currentMarks = {};
let judges = [];
let allParticipants = [];
let judgeMarks = {};
// Use server-side Apps Script when true; otherwise use local JSON + localStorage
const USE_SERVER = false;

// Load participants from local JSON when not using server
async function loadLocalParticipants() {
    try {
        const res = await fetch('data/participants.json');
        if (!res.ok) throw new Error('Failed to load participants.json');
        allParticipants = await res.json();
    } catch (e) {
        console.warn('Using embedded participant list fallback', e);
    }
}

function getJudgeMarksLocal() {
    if (!currentJudge) return {};
    try { return JSON.parse(localStorage.getItem(`celestia_judge_${currentJudge}`) || '{}'); } catch (e) { return {}; }
}

function saveJudgeMarkLocal(participantId, score) {
    if (!currentJudge) return;
    const key = `celestia_judge_${currentJudge}`;
    const marks = getJudgeMarksLocal();
    marks[participantId] = score;
    localStorage.setItem(key, JSON.stringify(marks));
}

function recomputeAggregatesLocal() {
    const aggregated = {};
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
    currentMarks = {};
    Object.entries(aggregated).forEach(([pid, data]) => {
        currentMarks[pid] = { average: (data.sum / data.total), votes: data.total, scores: [] };
    });
}

// Element References
const loginPage = document.getElementById('login-page');
const dashboardPage = document.getElementById('dashboard-page');
const loginError = document.getElementById('login-error');
const emailInput = document.getElementById('email');
const passwordInput = document.getElementById('password');
const loginBtn = document.getElementById('judge-login-btn');
const logoutBtn = document.getElementById('logout-btn');
const ratingModal = document.getElementById('rating-modal');
const modalClose = document.querySelector('.modal-close');
const submitScoreBtn = document.getElementById('submit-score-btn');
const navTabs = document.querySelectorAll('.nav-tab');
const tabPanels = document.querySelectorAll('.tab-panel');

// PAGE INITIALIZATION
document.addEventListener('DOMContentLoaded', () => {
    setupEventListeners();
    setupParticipantData();
    hidePageLoader();
});

function hidePageLoader() {
    const pageLoader = document.getElementById('page-loader');
    if (pageLoader) {
        setTimeout(() => {
            pageLoader.classList.add('hidden');
        }, 500);
    }
}

function setupEventListeners() {
    loginBtn.addEventListener('click', handleLogin);
    emailInput.addEventListener('keypress', (e) => e.key === 'Enter' && handleLogin());
    passwordInput.addEventListener('keypress', (e) => e.key === 'Enter' && handleLogin());
    logoutBtn.addEventListener('click', handleLogout);
    
    navTabs.forEach(tab => {
        tab.addEventListener('click', () => {
            const tabName = tab.getAttribute('data-tab');
            switchTab(tabName);
        });
    });

    modalClose.addEventListener('click', closeRatingModal);
    submitScoreBtn.addEventListener('click', submitScore);

    const modalSlider = document.getElementById('modal-slider');
    modalSlider.addEventListener('input', (e) => {
        document.getElementById('modal-score-display').textContent = e.target.value;
    });
}

// ================== LOGIN SYSTEM ==================

function handleLogin() {
    const email = emailInput.value.trim();
    const password = passwordInput.value.trim();

    if (!email || !password) {
        showLoginError('Please enter email and password');
        return;
    }

    loginBtn.disabled = true;
    loginBtn.textContent = 'Authenticating...';

    if (USE_SERVER) {
        google.script.run.withSuccessHandler(function(result) {
            if (result.success) {
                currentJudge = email;
                loginError.classList.remove('show');
                loginPage.classList.add('hidden');
                dashboardPage.classList.remove('hidden');
                updateJudgeBadge(email);
                startAutoRefresh();
                fetchDashboardData();
            } else {
                showLoginError('Invalid email or password');
            }
            loginBtn.disabled = false;
            loginBtn.textContent = 'Login';
        }).withFailureHandler(function(error) {
            showLoginError('Connection error: ' + error);
            loginBtn.disabled = false;
            loginBtn.textContent = 'Login';
        }).apiAuthenticateJudge(email, password);
    } else {
        // Local mode: accept any credentials
        currentJudge = email;
        loginError.classList.remove('show');
        loginPage.classList.add('hidden');
        dashboardPage.classList.remove('hidden');
        updateJudgeBadge(email);
        // load participants and marks locally
        loadLocalParticipants().then(() => {
            recomputeAggregatesLocal();
            judgeMarks = getJudgeMarksLocal();
            startAutoRefresh();
            updateDashboard();
        });
        loginBtn.disabled = false;
        loginBtn.textContent = 'Login';
    }
}

function showLoginError(message) {
    loginError.textContent = message;
    loginError.classList.add('show');
}

function handleLogout() {
    currentJudge = null;
    currentMarks = {};
    judgeMarks = {};
    emailInput.value = '';
    passwordInput.value = '';
    loginError.classList.remove('show');
    dashboardPage.classList.add('hidden');
    loginPage.classList.remove('hidden');
    stopAutoRefresh();
}

function updateJudgeBadge(judgeName) {
    const badgeName = document.querySelector('.badge-name');
    badgeName.textContent = judgeName;
}

// ================== DATA MANAGEMENT ==================

function setupParticipantData() {
    // This data should come from your main site
    // For now, using sample data that matches your gallery
    allParticipants = [
        { id: 1, name: 'Priya Sharma', college: 'Delhi University', category: 'Miss', image: 'img1.jpg' },
        { id: 2, name: 'Aisha Khan', college: 'Mumbai University', category: 'Miss', image: 'img2.jpg' },
        { id: 3, name: 'Ravi Kumar', college: 'Bangalore Institute', category: 'Mr', image: 'img3.jpg' },
        { id: 4, name: 'Aditi Singh', college: 'Chandigarh University', category: 'Miss', image: 'img4.jpg' },
        { id: 5, name: 'Arjun Patel', college: 'Gujarat University', category: 'Mr', image: 'img5.jpg' },
        { id: 6, name: 'Neha Gupta', college: 'Pune University', category: 'Miss', image: 'img6.jpg' },
        { id: 7, name: 'Vikram Singh', college: 'Hyderabad University', category: 'Mr', image: 'img7.jpg' },
        { id: 8, name: 'Zara Ahmed', college: 'Lucknow University', category: 'Miss', image: 'img8.jpg' }
    ];
}

function fetchDashboardData() {
    if (USE_SERVER) {
        google.script.run.withSuccessHandler(function(result) {
            currentMarks = result || {};
            updateDashboard();
            fetchJudgeMarks();
        }).withFailureHandler(function(error) {
            console.error('Error fetching marks:', error);
        }).apiGetMarks();
    } else {
        // Local: recompute aggregates from stored judge marks
        recomputeAggregatesLocal();
        updateDashboard();
        fetchJudgeMarks();
    }
}

function fetchJudgeMarks() {
    if (USE_SERVER) {
        google.script.run.withSuccessHandler(function(result) {
            judgeMarks = result || {};
            updateDashboard();
        }).withFailureHandler(function(error) {
            console.error('Error fetching judge marks:', error);
        }).apiGetMarksForJudge(currentJudge);
    } else {
        judgeMarks = getJudgeMarksLocal();
        updateDashboard();
    }
}

// ================== DASHBOARD UPDATES ==================

function updateDashboard() {
    updateStats();
    updateLeaderboard();
    updateQuickRating();
    updateAnalytics();
    updateMyVotes();
}

function updateStats() {
    const totalContestants = allParticipants.length;
    const totalVotes = Object.keys(judgeMarks).length;
    const remaining = totalContestants - totalVotes;
    const progress = Math.round((totalVotes / totalContestants) * 100);

    document.querySelector('[data-stat="contestants"] .stat-value').textContent = totalContestants;
    document.querySelector('[data-stat="votes"] .stat-value').textContent = totalVotes;
    document.querySelector('[data-stat="remaining"] .stat-value').textContent = remaining;
    document.querySelector('[data-stat="progress"] .stat-value').textContent = progress + '%';
}

function updateLeaderboard() {
    const leaderboard = document.getElementById('leaderboard-list');
    if (!leaderboard) return;

    // Sort participants by average score
    const ranked = allParticipants.map(p => {
        const score = currentMarks[p.id] || {};
        const avgScore = score.average || 0;
        const voteCount = score.votes || 0;
        return { ...p, avgScore, voteCount };
    }).sort((a, b) => b.avgScore - a.avgScore);

    leaderboard.innerHTML = ranked.map((p, index) => `
        <div class="leaderboard-item">
            <div class="leaderboard-rank">${index + 1}</div>
            <div class="leaderboard-info">
                <div class="leaderboard-name">${p.name}</div>
                <div class="leaderboard-college">${p.college}</div>
            </div>
            <div class="leaderboard-score">${p.avgScore.toFixed(1)}</div>
            <div class="leaderboard-votes">${p.voteCount} votes</div>
        </div>
    `).join('');
}

function updateQuickRating() {
    const ratingContainer = document.getElementById('quick-rating-grid');
    if (!ratingContainer) return;

    const missCategory = allParticipants.filter(p => p.category === 'Miss');
    const mrCategory = allParticipants.filter(p => p.category === 'Mr');

    const categories = [
        { label: 'Miss Celestia', participants: missCategory },
        { label: 'Mr Celestia', participants: mrCategory }
    ];

    let html = '';
    categories.forEach(cat => {
        html += `<div style="margin-bottom: 2rem;"><h4 style="color: #d4af37; margin-bottom: 1rem;">${cat.label}</h4>`;
        html += '<div style="display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 1rem;">';
        html += cat.participants.map(p => {
            const yourScore = judgeMarks[p.id] || null;
            return `
                <div class="contestant-card">
                    <img class="contestant-image" src="${p.image}" alt="${p.name}">
                    <div class="contestant-info">
                        <div class="contestant-name">${p.name}</div>
                        <div class="contestant-college">${p.college}</div>
                        <div class="contestant-current-score">
                            ${yourScore ? `Your Score: <strong>${yourScore}</strong>` : 'Not yet scored'}
                        </div>
                        <button class="rate-btn" onclick="openRatingModal(${p.id})">Rate</button>
                    </div>
                </div>
            `;
        }).join('');
        html += '</div></div>';
    });

    ratingContainer.innerHTML = html;
}

function updateAnalytics() {
    updateDistribution();
    updateJudgeStats();
    updateCategoryBreakdown();
    updateComparison();
}

function updateDistribution() {
    const distBars = document.querySelector('.dist-bars');
    if (!distBars) return;

    const distribution = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]; // 0-10 scores
    
    Object.values(currentMarks).forEach(data => {
        if (data.scores) {
            data.scores.forEach(score => {
                distribution[Math.round(score)]++;
            });
        }
    });

    const maxCount = Math.max(...distribution);
    distBars.innerHTML = distribution.map((count, i) => {
        const height = (count / maxCount) * 100 || 10;
        return `<div class="dist-bar" style="height: ${height}%;" title="${i} points: ${count} votes"></div>`;
    }).join('');
}

function updateJudgeStats() {
    const statsList = document.querySelector('.stats-list');
    if (!statsList) return;

    const allScores = [];
    Object.values(currentMarks).forEach(data => {
        if (data.scores) allScores.push(...data.scores);
    });

    const average = allScores.length > 0 ? (allScores.reduce((a, b) => a + b) / allScores.length).toFixed(1) : 0;
    const highest = allScores.length > 0 ? Math.max(...allScores) : 0;
    const lowest = allScores.length > 0 ? Math.min(...allScores) : 0;
    const median = allScores.length > 0 ? allScores.sort((a, b) => a - b)[Math.floor(allScores.length / 2)] : 0;

    statsList.innerHTML = `
        <div class="stat-row">
            <span>Average Score</span>
            <span class="stat-val">${average}</span>
        </div>
        <div class="stat-row">
            <span>Highest Score</span>
            <span class="stat-val">${highest}</span>
        </div>
        <div class="stat-row">
            <span>Lowest Score</span>
            <span class="stat-val">${lowest}</span>
        </div>
        <div class="stat-row">
            <span>Median Score</span>
            <span class="stat-val">${median}</span>
        </div>
        <div class="stat-row">
            <span>Total Votes Cast</span>
            <span class="stat-val">${Object.keys(judgeMarks).length}</span>
        </div>
    `;
}

function updateCategoryBreakdown() {
    const comparisonList = document.querySelector('.category-stats');
    if (!comparisonList) return;

    const missStats = calculateCategoryStats('Miss');
    const mrStats = calculateCategoryStats('Mr');

    const maxVotes = Math.max(missStats.votes, mrStats.votes) || 1;

    comparisonList.innerHTML = `
        <div class="category-item">
            <span class="cat-label">Miss Celestia</span>
            <div class="cat-bar">
                <div class="cat-fill" style="width: ${(missStats.votes / maxVotes) * 100}%"></div>
            </div>
            <span class="cat-count">${missStats.votes}</span>
        </div>
        <div class="category-item">
            <span class="cat-label">Mr Celestia</span>
            <div class="cat-bar">
                <div class="cat-fill" style="width: ${(mrStats.votes / maxVotes) * 100}%"></div>
            </div>
            <span class="cat-count">${mrStats.votes}</span>
        </div>
    `;
}

function calculateCategoryStats(category) {
    let votes = 0;
    let totalScore = 0;

    allParticipants.forEach(p => {
        if (p.category === category && currentMarks[p.id]) {
            votes += currentMarks[p.id].votes || 0;
            totalScore += currentMarks[p.id].average || 0;
        }
    });

    return {
        votes,
        average: votes > 0 ? (totalScore / votes).toFixed(1) : 0
    };
}

function updateComparison() {
    const comparisonList = document.querySelector('.comparison-list');
    if (!comparisonList) return;

    const missStats = calculateCategoryStats('Miss');
    const mrStats = calculateCategoryStats('Mr');

    const topFive = allParticipants.sort((a, b) => {
        return (currentMarks[b.id]?.average || 0) - (currentMarks[a.id]?.average || 0);
    }).slice(0, 5);

    comparisonList.innerHTML = `
        <div class="comp-row">
            <span>Miss Category Avg</span>
            <span class="comp-val">${missStats.average}</span>
        </div>
        <div class="comp-row">
            <span>Mr Category Avg</span>
            <span class="comp-val">${mrStats.average}</span>
        </div>
        ${topFive.map(p => `
            <div class="comp-row">
                <span>${p.name}</span>
                <span class="comp-val">${(currentMarks[p.id]?.average || 0).toFixed(1)}</span>
            </div>
        `).join('')}
    `;
}

function updateMyVotes() {
    const votesContainer = document.getElementById('myvotes-list');
    if (!votesContainer) return;

    const myVotes = [];
    Object.entries(judgeMarks).forEach(([participantId, score]) => {
        const participant = allParticipants.find(p => p.id == participantId);
        if (participant) {
            myVotes.push({
                ...participant,
                score,
                contestantId: participantId
            });
        }
    });

    if (myVotes.length === 0) {
        votesContainer.innerHTML = '<div class="loading">No votes submitted yet</div>';
        return;
    }

    votesContainer.innerHTML = myVotes.map(v => `
        <div class="vote-record">
            <div class="vote-info">
                <div class="vote-name">${v.name}</div>
                <div class="vote-date">${v.college}</div>
            </div>
            <div class="vote-score">${v.score}/10</div>
        </div>
    `).join('');
}

// ================== TAB SWITCHING ==================

function switchTab(tabName) {
    // Deactivate all tabs
    navTabs.forEach(tab => tab.classList.remove('active'));
    tabPanels.forEach(panel => panel.classList.remove('active'));

    // Activate selected tab
    const activeTab = document.querySelector(`.nav-tab[data-tab="${tabName}"]`);
    const activePanel = document.getElementById(`${tabName}-tab`);

    if (activeTab) activeTab.classList.add('active');
    if (activePanel) activePanel.classList.add('active');
}

// ================== RATING MODAL ==================

function openRatingModal(participantId) {
    const participant = allParticipants.find(p => p.id === participantId);
    if (!participant) return;

    // Set modal data
    document.getElementById('modal-img').src = participant.image;
    document.getElementById('modal-name').textContent = participant.name;
    document.getElementById('modal-college').textContent = participant.college;
    document.getElementById('modal-category').textContent = participant.category + ' Celestia';

    // Get current score if exists
    const currentScore = judgeMarks[participantId] || 0;
    document.getElementById('modal-slider').value = currentScore;
    document.getElementById('modal-score-display').textContent = currentScore;

    // Get average score for this participant
    const avgScore = currentMarks[participantId]?.average || 'Not yet rated';
    document.getElementById('modal-avg-score').textContent = 
        typeof avgScore === 'number' ? avgScore.toFixed(1) : avgScore;

    // Store current participant for submission
    ratingModal.dataset.participantId = participantId;

    ratingModal.classList.remove('hidden');
}

function closeRatingModal() {
    ratingModal.classList.add('hidden');
}

function submitScore() {
    const participantId = parseInt(ratingModal.dataset.participantId);
    const score = parseInt(document.getElementById('modal-slider').value);

    if (!currentJudge || !participantId || !score) {
        alert('Invalid score');
        return;
    }

    submitScoreBtn.disabled = true;
    submitScoreBtn.textContent = 'Submitting...';
    if (USE_SERVER) {
        google.script.run.withSuccessHandler(function(result) {
            if (result.success) {
                judgeMarks[participantId] = score;
                closeRatingModal();
                fetchDashboardData();
                showNotification('Score submitted successfully');
            } else {
                alert('Error submitting score: ' + (result.error || 'Unknown error'));
            }
            submitScoreBtn.disabled = false;
            submitScoreBtn.textContent = 'Submit Score';
        }).withFailureHandler(function(error) {
            alert('Error: ' + error);
            submitScoreBtn.disabled = false;
            submitScoreBtn.textContent = 'Submit Score';
        }).apiSaveMark(participantId, currentJudge, score);
    } else {
        // Local: save per-judge mark and recompute
        saveJudgeMarkLocal(participantId, score);
        judgeMarks[participantId] = score;
        recomputeAggregatesLocal();
        closeRatingModal();
        updateDashboard();
        showNotification('Score submitted (local)');
        submitScoreBtn.disabled = false;
        submitScoreBtn.textContent = 'Submit Score';
    }
}

// ================== AUTO-REFRESH ==================

let autoRefreshInterval = null;

function startAutoRefresh() {
    autoRefreshInterval = setInterval(() => {
        if (currentJudge) {
            fetchDashboardData();
        }
    }, 3000); // Refresh every 3 seconds
}

function stopAutoRefresh() {
    if (autoRefreshInterval) {
        clearInterval(autoRefreshInterval);
        autoRefreshInterval = null;
    }
}

// ================== NOTIFICATION ==================

function showNotification(message) {
    const notification = document.createElement('div');
    notification.style.cssText = `
        position: fixed;
        bottom: 20px;
        right: 20px;
        background: linear-gradient(135deg, #2ed573, #25a659);
        color: white;
        padding: 15px 25px;
        border-radius: 8px;
        z-index: 2000;
        animation: slideIn 0.3s ease, slideOut 0.3s ease 2.7s forwards;
    `;
    notification.textContent = message;

    const style = document.createElement('style');
    style.textContent = `
        @keyframes slideIn {
            from { transform: translateX(400px); }
            to { transform: translateX(0); }
        }
        @keyframes slideOut {
            from { transform: translateX(0); }
            to { transform: translateX(400px); }
        }
    `;
    document.head.appendChild(style);
    document.body.appendChild(notification);

    setTimeout(() => notification.remove(), 3000);
}

// ================== EXPORT FUNCTIONALITY ==================

function exportVotes() {
    let csv = 'Participant Name,College,Category,Your Score\n';
    
    Object.entries(judgeMarks).forEach(([participantId, score]) => {
        const p = allParticipants.find(x => x.id == participantId);
        if (p) {
            csv += `${p.name},${p.college},${p.category},${score}\n`;
        }
    });

    const element = document.createElement('a');
    element.setAttribute('href', 'data:text/csv;charset=utf-8,' + encodeURIComponent(csv));
    element.setAttribute('download', `judge_${currentJudge}_votes_${new Date().toISOString().slice(0, 10)}.csv`);
    element.style.display = 'none';
    document.body.appendChild(element);
    element.click();
    document.body.removeChild(element);
}
