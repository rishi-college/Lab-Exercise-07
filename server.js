// server.js
// Pure Node.js REST API for "Student Freelancer Workplace"
// Serves /, /api, /api/items and static index.html file (if present).
// Supports query parameters and CORS.

const http = require('http');
const url = require('url');
const fs = require('fs');
const path = require('path');

const PORT = 3000;

// Sample in-memory data (freelancers)
const freelancers = [
  {
    id: 1,
    name: "Aisha Kumar",
    skills: ["web", "react", "tailwind"],
    services: ["Frontend Dev", "Landing Pages"],
    hourlyRate: 12,
    rating: 4.7,
    location: "Bengaluru",
    available: true,
    portfolio: "https://example.com/aisha"
  },
  {
    id: 2,
    name: "Rahul Verma",
    skills: ["node", "express", "db"],
    services: ["Backend Dev", "APIs"],
    hourlyRate: 15,
    rating: 4.5,
    location: "Mumbai",
    available: false,
    portfolio: "https://example.com/rahul"
  },
  {
    id: 3,
    name: "Priya Sen",
    skills: ["ui", "figma", "design"],
    services: ["UI/UX", "Prototyping"],
    hourlyRate: 10,
    rating: 4.8,
    location: "Delhi",
    available: true,
    portfolio: "https://example.com/priya"
  },
  {
    id: 4,
    name: "Aman Singh",
    skills: ["python", "ml", "data"],
    services: ["ML Models", "Data Analysis"],
    hourlyRate: 25,
    rating: 4.6,
    location: "Kolkata",
    available: true,
    portfolio: "https://example.com/aman"
  },
  {
    id: 5,
    name: "Sneha Rao",
    skills: ["wordpress", "php"],
    services: ["WP Sites", "Ecommerce"],
    hourlyRate: 8,
    rating: 4.2,
    location: "Hyderabad",
    available: true,
    portfolio: "https://example.com/sneha"
  },
  {
    id: 6,
    name: "Dev Patel",
    skills: ["react", "node", "fullstack"],
    services: ["Fullstack Apps", "SPAs"],
    hourlyRate: 18,
    rating: 4.9,
    location: "Chennai",
    available: false,
    portfolio: "https://example.com/dev"
  },
  // add more if you like...
];

// Utility: set CORS headers
function setCorsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
}

// Utility: basic static file server for index.html
function serveStaticFile(res, filepath) {
  const ext = path.extname(filepath).toLowerCase();
  const map = {
    '.html': 'text/html',
    '.js': 'application/javascript',
    '.css': 'text/css',
    '.json': 'application/json'
  };
  const contentType = map[ext] || 'application/octet-stream';
  fs.readFile(filepath, (err, data) => {
    if (err) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain');
      res.end('404 - Not Found');
      return;
    }
    res.statusCode = 200;
    res.setHeader('Content-Type', contentType);
    res.end(data);
  });
}

// Filtering logic: support skill, q (text search), minRate, maxRate, available, rating, sort, page, limit
function filterFreelancers(all, query) {
  let results = all.slice();

  // text search q -> name, services, skills, location
  if (query.q) {
    const q = String(query.q).toLowerCase();
    results = results.filter(f =>
      f.name.toLowerCase().includes(q) ||
      f.services.join(' ').toLowerCase().includes(q) ||
      f.skills.join(' ').toLowerCase().includes(q) ||
      (f.location && f.location.toLowerCase().includes(q))
    );
  }

  // skill exact (skill in skills array)
  if (query.skill) {
    const skill = String(query.skill).toLowerCase();
    results = results.filter(f => f.skills.some(s => s.toLowerCase() === skill));
  }

  // numeric ranges
  if (query.minRate) {
    const min = Number(query.minRate) || 0;
    results = results.filter(f => Number(f.hourlyRate) >= min);
  }
  if (query.maxRate) {
    const max = Number(query.maxRate);
    if (!isNaN(max)) results = results.filter(f => Number(f.hourlyRate) <= max);
  }

  if (query.rating) {
    const r = Number(query.rating);
    if (!isNaN(r)) results = results.filter(f => Number(f.rating) >= r);
  }

  // availability boolean
  if (query.available !== undefined) {
    // Accept available=true or available=false (string)
    const val = String(query.available).toLowerCase();
    if (val === 'true' || val === 'false') {
      const bool = val === 'true';
      results = results.filter(f => Boolean(f.available) === bool);
    }
  }

  // generic equality filter: if any query key matches top-level field (id, location, services)
  for (const key of Object.keys(query)) {
    if (['q','skill','minRate','maxRate','rating','available','sort','page','limit'].includes(key)) continue;
    if (['id','location','name'].includes(key)) {
      results = results.filter(f => String(f[key]).toLowerCase() === String(query[key]).toLowerCase());
    }
  }

  // sorting
  if (query.sort) {
    const s = String(query.sort).toLowerCase();
    if (s === 'rate_asc') results.sort((a,b) => a.hourlyRate - b.hourlyRate);
    else if (s === 'rate_desc') results.sort((a,b) => b.hourlyRate - a.hourlyRate);
    else if (s === 'rating_desc') results.sort((a,b) => b.rating - a.rating);
    else if (s === 'rating_asc') results.sort((a,b) => a.rating - b.rating);
  }

  // pagination
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.max(1, Math.min(50, Number(query.limit) || 10)); // limit max 50
  const total = results.length;
  const start = (page - 1) * limit;
  const paged = results.slice(start, start + limit);

  return {
    total,
    page,
    limit,
    results: paged
  };
}

const server = http.createServer((req, res) => {
  setCorsHeaders(res);

  // Handle preflight
  if (req.method === 'OPTIONS') {
    res.writeHead(204);
    return res.end();
  }

  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname || '/';

  // API endpoint(s)
  if (pathname === '/api' || pathname === '/api/items' || pathname.startsWith('/api/items/')) {
    if (req.method !== 'GET') {
      res.writeHead(405, {'Content-Type': 'application/json'});
      res.end(JSON.stringify({ error: 'Method not allowed' }));
      return;
    }

    // support /api/items/:id to get single item
    const parts = pathname.split('/').filter(Boolean);
    if (parts.length === 2 && parts[0] === 'api' && parts[1].startsWith('items')) {
      // might be /api/items or /api/items/ID
      const maybeId = pathname.replace('/api/items/', '');
      if (maybeId && !isNaN(Number(maybeId))) {
        const id = Number(maybeId);
        const found = freelancers.find(f => f.id === id);
        if (!found) {
          res.writeHead(404, {'Content-Type': 'application/json'});
          res.end(JSON.stringify({ error: 'Not found' }));
          return;
        }
        res.writeHead(200, {'Content-Type': 'application/json'});
        res.end(JSON.stringify(found));
        return;
      }
    }

    const filtered = filterFreelancers(freelancers, parsed.query);
    res.writeHead(200, {'Content-Type': 'application/json'});
    res.end(JSON.stringify(filtered));
    return;
  }

  // Serve static index.html from same folder (if exists). This makes it easy to open UI at localhost:3000
  const filepath = path.join(__dirname, 'index.html');
  if (pathname === '/' || pathname === '/index.html') {
    if (fs.existsSync(filepath)) {
      return serveStaticFile(res, filepath);
    } else {
      // fallback: simple homepage
      res.writeHead(200, {'Content-Type': 'text/html'});
      res.end('<h1>Student Freelancer Workplace API</h1><p>Place an index.html next to server.js to use the UI.</p>');
      return;
    }
  }

  // Otherwise 404
  res.writeHead(404, {'Content-Type': 'application/json'});
  res.end(JSON.stringify({ error: 'Not found' }));
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log('API endpoints: GET /api  GET /api/items  GET /api/items/:id');
});
