let adminToken = sessionStorage.getItem('techball_token') || '';
let leaguesCache = [];
let teamsCache = [];

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    document.querySelectorAll('.tab-panel').forEach((p) => p.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(`tab-${btn.dataset.tab}`).classList.add('active');
  });
});

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.remove('hidden');
  setTimeout(() => toast.classList.add('hidden'), 3000);
}

async function initApp() {
  const [leaguesRes, teamsRes] = await Promise.all([
    fetch('/api/leagues'),
    fetch('/api/teams')
  ]);
  leaguesCache = await leaguesRes.json();
  teamsCache = await teamsRes.json();

  populateSelects();
  updateAuthUI();
  await Promise.all([loadMatches(), loadStandings(), loadTeams(), loadPlayers()]);
}

function populateSelects() {
  const leagueOptions = leaguesCache.map((l) => `<option value="${l.id}">${l.name}</option>`).join('');
  document.getElementById('match-league-filter').innerHTML = `<option value="">Всички първенства</option>` + leagueOptions;
  document.getElementById('team-league-filter').innerHTML = `<option value="">Всички първенства</option>` + leagueOptions;
  document.getElementById('player-league-filter').innerHTML = `<option value="">Всички първенства</option>` + leagueOptions;
  document.getElementById('standings-league-select').innerHTML = leagueOptions;
  document.getElementById('new-match-league').innerHTML = leagueOptions;

  const teamOptions = teamsCache.map((t) => `<option value="${t.id}">${t.name} (${t.league_name})</option>`).join('');
  document.getElementById('new-match-home').innerHTML = teamOptions;
  document.getElementById('new-match-away').innerHTML = teamOptions;
  document.getElementById('new-player-team').innerHTML = teamOptions;
}

// 1. Мачове
async function loadMatches() {
  const search = document.getElementById('match-search').value;
  const league = document.getElementById('match-league-filter').value;
  const status = document.getElementById('match-status-filter').value;

  const params = new URLSearchParams();
  if (search) params.append('search', search);
  if (league) params.append('league_id', league);
  if (status) params.append('status', status);

  const res = await fetch(`/api/matches?${params.toString()}`);
  const matches = await res.json();

  document.getElementById('matches-count').textContent = matches.length;
  const container = document.getElementById('matches-list');
  container.innerHTML = matches.map((m) => `
    <div class="match-card">
      <div>
        <div class="muted">${m.league_name} • ${m.match_date}</div>
        <div class="match-teams">
          <span>${m.home_team_name}</span>
          <span class="score-pill">${m.status === 'finished' ? `${m.home_score} : ${m.away_score}` : 'vs'}</span>
          <span>${m.away_team_name}</span>
        </div>
        ${m.details ? `<div class="muted" style="margin-top:4px">${m.details}</div>` : ''}
      </div>
      <span class="badge ${m.status === 'finished' ? 'badge-finished' : 'badge-upcoming'}">
        ${m.status === 'finished' ? 'Завършил' : 'Предстоящ'}
      </span>
    </div>
  `).join('');

  renderAdminMatches(matches);
}

// 2. Класиране
async function loadStandings() {
  const leagueId = document.getElementById('standings-league-select').value || 1;
  const res = await fetch(`/api/standings?league_id=${leagueId}`);
  const rows = await res.json();

  document.getElementById('standings-body').innerHTML = rows.map((r, i) => `
    <tr>
      <td><strong>${i + 1}</strong></td>
      <td>${r.team_name}</td>
      <td>${r.played}</td>
      <td>${r.won}</td>
      <td>${r.drawn}</td>
      <td>${r.lost}</td>
      <td>${r.gf}:${r.ga} (${r.gd >= 0 ? '+' + r.gd : r.gd})</td>
      <td><strong style="color:var(--accent)">${r.points}</strong></td>
    </tr>
  `).join('');
}

// 3. Отбори
async function loadTeams() {
  const search = document.getElementById('team-search').value;
  const league = document.getElementById('team-league-filter').value;
  const params = new URLSearchParams();
  if (search) params.append('search', search);
  if (league) params.append('league_id', league);

  const res = await fetch(`/api/teams?${params.toString()}`);
  const teams = await res.json();

  document.getElementById('teams-count').textContent = teams.length;
  document.getElementById('teams-list').innerHTML = teams.map((t) => `
    <div class="card">
      <div class="badge badge-upcoming" style="display:inline-block;margin-bottom:8px">${t.league_name}</div>
      <h3>${t.name}</h3>
      <p class="muted">Град: ${t.city}</p>
      <p class="muted">Стадион: ${t.stadium}</p>
      <p class="muted">Треньор: ${t.coach}</p>
    </div>
  `).join('');
}

// 4. Футболисти
async function loadPlayers() {
  const search = document.getElementById('player-search').value;
  const position = document.getElementById('player-position-filter').value;
  const league = document.getElementById('player-league-filter').value;
  const params = new URLSearchParams();
  if (search) params.append('search', search);
  if (position) params.append('position', position);
  if (league) params.append('league_id', league);

  const res = await fetch(`/api/players?${params.toString()}`);
  const players = await res.json();

  document.getElementById('players-count').textContent = players.length;
  document.getElementById('players-body').innerHTML = players.map((p, i) => `
    <tr>
      <td>${i + 1}</td>
      <td><strong>${p.name}</strong></td>
      <td>${p.team_name}</td>
      <td><span class="muted">${p.league_name}</span></td>
      <td>${p.position}</td>
      <td>${p.age}</td>
      <td><strong style="color:var(--accent)">${p.goals}</strong></td>
      <td>${p.assists}</td>
    </tr>
  `).join('');
}

// 5. Админ автентикация и CRUD
function updateAuthUI() {
  const loggedIn = Boolean(adminToken);
  document.getElementById('admin-login-box').classList.toggle('hidden', loggedIn);
  document.getElementById('admin-dashboard').classList.toggle('hidden', !loggedIn);
}

document.getElementById('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const username = document.getElementById('admin-user').value;
  const password = document.getElementById('admin-pass').value;

  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password })
  });
  const data = await res.json();

  if (res.ok) {
    adminToken = data.token;
    sessionStorage.setItem('techball_token', adminToken);
    document.getElementById('login-error').textContent = '';
    updateAuthUI();
    showToast('Успешен вход като администратор!');
  } else {
    document.getElementById('login-error').textContent = data.error;
  }
});

document.getElementById('logout-btn').addEventListener('click', () => {
  adminToken = '';
  sessionStorage.removeItem('techball_token');
  updateAuthUI();
});

document.getElementById('add-match-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    league_id: document.getElementById('new-match-league').value,
    home_team_id: document.getElementById('new-match-home').value,
    away_team_id: document.getElementById('new-match-away').value,
    match_date: document.getElementById('new-match-date').value,
    status: document.getElementById('new-match-status').value,
    home_score: document.getElementById('new-match-hscore').value,
    away_score: document.getElementById('new-match-ascore').value,
    details: document.getElementById('new-match-details').value
  };

  const res = await fetch('/api/matches', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify(body)
  });

  if (res.ok) {
    showToast('Срещата е записана в базата данни!');
    e.target.reset();
    await Promise.all([loadMatches(), loadStandings()]);
  } else {
    const err = await res.json();
    alert(err.error);
  }
});

document.getElementById('add-player-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    name: document.getElementById('new-player-name').value,
    team_id: document.getElementById('new-player-team').value,
    position: document.getElementById('new-player-pos').value,
    age: document.getElementById('new-player-age').value,
    goals: document.getElementById('new-player-goals').value,
    assists: document.getElementById('new-player-assists').value
  };

  const res = await fetch('/api/players', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify(body)
  });

  if (res.ok) {
    showToast('Футболистът е добавен в базата данни!');
    e.target.reset();
    await loadPlayers();
  }
});

function renderAdminMatches(matches) {
  const container = document.getElementById('admin-matches-list');
  container.innerHTML = matches.map((m) => `
    <div class="admin-match-row">
      <span><strong>${m.home_team_name}</strong> vs <strong>${m.away_team_name}</strong> (${m.league_name})</span>
      <div style="display:flex;align-items:center;gap:6px;">
        <input type="number" id="hs-${m.id}" value="${m.home_score ?? 0}" min="0" />
        <span>:</span>
        <input type="number" id="as-${m.id}" value="${m.away_score ?? 0}" min="0" />
        <button class="btn-primary btn-small" onclick="updateMatch(${m.id})">Запази резултат</button>
        <button class="btn-danger btn-small" onclick="deleteMatch(${m.id})">Изтрий</button>
      </div>
    </div>
  `).join('');
}

window.updateMatch = async (id) => {
  const home_score = document.getElementById(`hs-${id}`).value;
  const away_score = document.getElementById(`as-${id}`).value;
  const res = await fetch(`/api/matches/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
    body: JSON.stringify({ home_score, away_score, status: 'finished' })
  });
  if (res.ok) {
    showToast('Резултатът е обновен и класирането е преизчислено!');
    await Promise.all([loadMatches(), loadStandings()]);
  }
};

window.deleteMatch = async (id) => {
  const res = await fetch(`/api/matches/${id}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${adminToken}` }
  });
  if (res.ok) {
    showToast('Срещата е изтрита от базата!');
    await Promise.all([loadMatches(), loadStandings()]);
  }
};

document.getElementById('match-search').addEventListener('input', loadMatches);
document.getElementById('match-league-filter').addEventListener('change', loadMatches);
document.getElementById('match-status-filter').addEventListener('change', loadMatches);
document.getElementById('standings-league-select').addEventListener('change', loadStandings);
document.getElementById('team-search').addEventListener('input', loadTeams);
document.getElementById('team-league-filter').addEventListener('change', loadTeams);
document.getElementById('player-search').addEventListener('input', loadPlayers);
document.getElementById('player-league-filter').addEventListener('change', loadPlayers);
document.getElementById('player-position-filter').addEventListener('change', loadPlayers);

initApp();
