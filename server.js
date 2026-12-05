const express = require('express');
const path = require('path');
const pool = require('./db');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

const CATEGORIES = ['Boys Hostel', 'Girls Hostel'];

function validPoint(lat, lng) {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

function fail(res, err) {
  console.error(err.message);
  res.status(500).json({ error: 'Database error: ' + (err.message || err.code) });
}

// Sab hostels GeoJSON mein
app.get('/api/hostels', async (req, res) => {
  try {
    const { rows } = await pool.query(
      'SELECT id, name, category, is_private, area, plus_code, source, verified, ST_AsGeoJSON(geom) AS geometry FROM hostels ORDER BY id');
    res.json({
      type: 'FeatureCollection',
      features: rows.map(({ geometry, ...properties }) => ({
        type: 'Feature', geometry: JSON.parse(geometry), properties
      }))
    });
  } catch (err) { fail(res, err); }
});

// Naya hostel add karna
app.post('/api/hostels', async (req, res) => {
  const { name, category, is_private, lat, lng } = req.body;
  if (typeof name !== 'string' || !name.trim() || name.length > 120 ||
      !CATEGORIES.includes(category) || typeof is_private !== 'boolean' || !validPoint(lat, lng)) {
    return res.status(400).json({ error: 'Name, category aur location zaroori hain.' });
  }
  try {
    await pool.query(
      `INSERT INTO hostels (name, category, is_private, verified, geom)
       VALUES ($1, $2, $3, TRUE, ST_SetSRID(ST_MakePoint($4, $5), 4326))`,
      [name.trim(), category, is_private, lng, lat]);
    res.status(201).json({ ok: true });
  } catch (err) { fail(res, err); }
});

// Location theek karna
app.put('/api/hostels/:id/location', async (req, res) => {
  const id = Number(req.params.id);
  const { lat, lng } = req.body;
  if (!Number.isInteger(id) || !validPoint(lat, lng)) {
    return res.status(400).json({ error: 'Invalid data.' });
  }
  try {
    const result = await pool.query(
      'UPDATE hostels SET geom = ST_SetSRID(ST_MakePoint($1, $2), 4326), verified = TRUE, source = \'Corrected on map\', plus_code = NULL WHERE id = $3',
      [lng, lat, id]);
    if (!result.rowCount) return res.status(404).json({ error: 'Hostel nahi mila.' });
    res.json({ ok: true });
  } catch (err) { fail(res, err); }
});

app.listen(3066, '127.0.0.1', () => console.log('Server chal raha hai: http://localhost:3066'));
