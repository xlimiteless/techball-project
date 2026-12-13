const express = require('express');
const path = require('path');
const { initDatabase, queryAll, runQuery } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const ADMIN_TOKEN = 'techball-admin-secret-2026';

app.use(express.json());
app.use(express.static(path.join(__dirname, '../frontend')));

function requireAdmin(req, res, next) {
  const authHeader = req.headers.authorization;
  if (authHeader === `Bearer ${ADMIN_TOKEN}`) {
    return next();
  }
  return res.status(401).json({ error: 'Неоторизиран достъп! Изисква се вход като администратор.' });
}

app.post('/api/auth/login', (req, res) => {
  const { username, password } = req.body;
  if (username === 'admin' && password === 'admin123') {
    return res.json({ token: ADMIN_TOKEN, user: { username: 'admin', role: 'Administrator' } });
  }
  return res.status(401).json({ error: 'Грешно потребителско име или парола.' });
});

app.get('/api/leagues', (req, res) => {
  const leagues = queryAll('SELECT * FROM leagues');
  res.json(leagues);
});

app.get('/api/matches', (req, res) => {
  const { league_id, status, search } = req.query;
  let sql = `
    SELECT m.*, 
           l.name AS league_name,
           ht.name AS home_team_name, 
           at.name AS away_team_name
    FROM matches m
    JOIN leagues l ON m.league_id = l.id
    JOIN teams ht ON m.home_team_id = ht.id
    JOIN teams at ON m.away_team_id = at.id
    WHERE 1=1
  `;
  const params = [];

  if (league_id) {
    sql += ' AND m.league_id = ?';
    params.push(Number(league_id));
  }
  if (status) {
    sql += ' AND m.status = ?';
    params.push(status);
  }
  if (search) {
    sql += ' AND (ht.name LIKE ? OR at.name LIKE ? OR l.name LIKE ?)';
    const term = `%${search}%`;
    params.push(term, term, term);
  }

  sql += ' ORDER BY m.match_date DESC';
  res.json(queryAll(sql, params));
});

app.get('/api/standings', (req, res) => {
  const leagueId = Number(req.query.league_id || 1);
  const teams = queryAll('SELECT * FROM teams WHERE league_id = ?', [leagueId]);
  const finishedMatches = queryAll(
    "SELECT * FROM matches WHERE league_id = ? AND status = 'finished'",
    [leagueId]
  );

  const table = teams.map((team) => ({
    team_id: team.id,
    team_name: team.name,
    played: 0,
    won: 0,
    drawn: 0,
    lost: 0,
    gf: 0,
    ga: 0,
    gd: 0,
    points: 0
  }));

  const map = new Map(table.map((row) => [row.team_id, row]));

  for (const m of finishedMatches) {
    const home = map.get(m.home_team_id);
    const away = map.get(m.away_team_id);
    if (!home || !away || m.home_score === null || m.away_score === null) continue;

    home.played += 1;
    away.played += 1;
    home.gf += m.home_score;
    home.ga += m.away_score;
    away.gf += m.away_score;
    away.ga += m.home_score;

    if (m.home_score > m.away_score) {
      home.won += 1;
      home.points += 3;
      away.lost += 1;
    } else if (m.home_score < m.away_score) {
      away.won += 1;
      away.points += 3;
      home.lost += 1;
    } else {
      home.drawn += 1;
      away.drawn += 1;
      home.points += 1;
      away.points += 1;
    }
  }

  for (const row of table) {
    row.gd = row.gf - row.ga;
  }

  table.sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf);
  res.json(table);
});

app.get('/api/teams', (req, res) => {
  const { search, league_id } = req.query;
  let sql = `
    SELECT t.*, l.name AS league_name 
    FROM teams t 
    JOIN leagues l ON t.league_id = l.id
    WHERE 1=1
  `;
  const params = [];
  if (league_id) {
    sql += ' AND t.league_id = ?';
    params.push(Number(league_id));
  }
  if (search) {
    sql += ' AND (t.name LIKE ? OR t.city LIKE ? OR l.name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  res.json(queryAll(sql, params));
});

app.get('/api/players', (req, res) => {
  const { search, position, league_id } = req.query;
  let sql = `
    SELECT p.*, t.name AS team_name, l.name AS league_name
    FROM players p 
    JOIN teams t ON p.team_id = t.id
    JOIN leagues l ON t.league_id = l.id
    WHERE 1=1
  `;
  const params = [];
  if (league_id) {
    sql += ' AND t.league_id = ?';
    params.push(Number(league_id));
  }
  if (search) {
    sql += ' AND (p.name LIKE ? OR t.name LIKE ?)';
    params.push(`%${search}%`, `%${search}%`);
  }
  if (position) {
    sql += ' AND p.position = ?';
    params.push(position);
  }
  sql += ' ORDER BY p.goals DESC, p.assists DESC';
  res.json(queryAll(sql, params));
});

// --- ЗАЩИТЕНИ ADMIN CRUD ENDPOINT-И ---
app.post('/api/matches', requireAdmin, (req, res) => {
  const { league_id, home_team_id, away_team_id, home_score, away_score, match_date, status, details } = req.body;
  if (!league_id || !home_team_id || !away_team_id || home_team_id === away_team_id || !match_date) {
    return res.status(400).json({ error: 'Невалидни данни за срещата.' });
  }

  const hScore = status === 'finished' ? Number(home_score ?? 0) : null;
  const aScore = status === 'finished' ? Number(away_score ?? 0) : null;

  runQuery(
    `INSERT INTO matches (league_id, home_team_id, away_team_id, home_score, away_score, match_date, status, details)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [Number(league_id), Number(home_team_id), Number(away_team_id), hScore, aScore, match_date, status, details || '']
  );
  res.status(201).json({ message: 'Срещата е добавена успешно.' });
});

app.put('/api/matches/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const { home_score, away_score, status, details } = req.body;

  const hScore = status === 'finished' ? Number(home_score ?? 0) : null;
  const aScore = status === 'finished' ? Number(away_score ?? 0) : null;

  runQuery(
    `UPDATE matches SET home_score = ?, away_score = ?, status = ?, details = COALESCE(?, details) WHERE id = ?`,
    [hScore, aScore, status, details, Number(id)]
  );
  res.json({ message: 'Резултатът е обновен успешно.' });
});

app.delete('/api/matches/:id', requireAdmin, (req, res) => {
  runQuery('DELETE FROM matches WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Срещата е изтрита.' });
});

app.post('/api/players', requireAdmin, (req, res) => {
  const { name, team_id, position, age, goals, assists } = req.body;
  if (!name || !team_id || !position) {
    return res.status(400).json({ error: 'Попълнете име, отбор и позиция.' });
  }
  runQuery(
    `INSERT INTO players (name, team_id, position, age, goals, assists) VALUES (?, ?, ?, ?, ?, ?)`,
    [name, Number(team_id), position, Number(age || 22), Number(goals || 0), Number(assists || 0)]
  );
  res.status(201).json({ message: 'Футболистът е добавен успешно.' });
});

app.delete('/api/players/:id', requireAdmin, (req, res) => {
  runQuery('DELETE FROM players WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Футболистът е изтрит.' });
});

initDatabase().then(() => {
  app.listen(PORT, () => {
    console.log(`TechBall Full-Stack сървърът работи на: http://localhost:${PORT}`);
  });
});
