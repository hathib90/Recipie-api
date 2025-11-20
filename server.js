// server.js
const express = require('express');
const cors = require('cors');
const fs = require('fs').promises;
const path = require('path');

const app = express();
app.use(cors()); // allow all origins - OK for this assignment
app.use(express.json());

const DATA_DIR = path.join(__dirname, 'data');
const RECIPES_FILE = path.join(DATA_DIR, 'recipes.json');

// Helper: ensure data dir and file exist
async function ensureRecipesFile() {
  try {
    await fs.mkdir(DATA_DIR, { recursive: true });
    // If file missing, create with empty array
    try {
      await fs.access(RECIPES_FILE);
    } catch (err) {
      await fs.writeFile(RECIPES_FILE, JSON.stringify([], null, 2));
    }
  } catch (err) {
    throw err;
  }
}

// Helper: read recipes (returns array)
async function readRecipes() {
  await ensureRecipesFile();
  const raw = await fs.readFile(RECIPES_FILE, 'utf8');
  try {
    return JSON.parse(raw);
  } catch (err) {
    // If JSON corrupted, back it up and reset to empty array
    const corruptPath = RECIPES_FILE + '.corrupt-' + Date.now();
    await fs.copyFile(RECIPES_FILE, corruptPath);
    await fs.writeFile(RECIPES_FILE, JSON.stringify([], null, 2));
    return [];
  }
}

// Helper: write recipes (atomic-ish)
async function writeRecipes(recipes) {
  // write to temp file then rename for safer writes
  const tmp = RECIPES_FILE + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(recipes, null, 2));
  await fs.rename(tmp, RECIPES_FILE);
}

// GET /api/recipes
app.get('/api/recipes', async (req, res) => {
  try {
    const recipes = await readRecipes();
    res.json(recipes);
  } catch (err) {
    console.error('Failed to read recipes', err);
    res.status(500).json({ error: 'Failed to read recipes' });
  }
});

// POST /api/recipes
app.post('/api/recipes', async (req, res) => {
  try {
    const { title, ingredients, instructions, cookTime, difficulty } = req.body;

    // Basic validation: required fields not blank
    if (!title || !ingredients || !instructions) {
      return res.status(400).json({ error: 'title, ingredients and instructions are required and cannot be blank' });
    }

    // Ingredients could be a string or array - normalise to array of trimmed strings
    let ingList = ingredients;
    if (typeof ingredients === 'string') {
      // split by newline or comma
      ingList = ingredients.split(/\r?\n|,/).map(s => s.trim()).filter(Boolean);
    } else if (Array.isArray(ingredients)) {
      ingList = ingredients.map(i => String(i).trim()).filter(Boolean);
    } else {
      return res.status(400).json({ error: 'ingredients must be a string or array' });
    }

    const newRecipe = {
      id: Date.now().toString(),
      title: String(title).trim(),
      ingredients: ingList,
      instructions: String(instructions).trim(),
      cookTime: cookTime ? String(cookTime).trim() : '',
      difficulty: difficulty ? String(difficulty).trim() : 'medium',
      createdAt: new Date().toISOString()
    };

    const recipes = await readRecipes();
    recipes.unshift(newRecipe); // newest first
    await writeRecipes(recipes);

    // Return newly created recipe
    res.status(201).json(newRecipe);
  } catch (err) {
    console.error('Failed to add recipe', err);
    res.status(500).json({ error: 'Failed to add recipe' });
  }
});

// health endpoint
app.get('/_health', (req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Recipe API listening on port ${PORT}`);
});
