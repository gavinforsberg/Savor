// Parse one plain-text recipe into editable fields. Keep the cook's wording and
// quantities intact, including text that doesn't fit the usual recipe sections.
(() => {
  'use strict';

  const bullet = /^(?:[-+*–—]\s+|[•∙·‣▪●○◦□☐☑✓▢]\s*|\[[ xX]?\]\s*)/;
  const numbered = /^(?:\(\d+\)|\d+[.):]|\d+\s+[-–—])(?:\s+|$)/;
  const stepLabel = /^step\s+\d+(?:\s*[.:)–—-]\s*|\s+|$)/i;
  const quantity = /^(?:\d|[¼½¾⅐-⅞]|(?:one|two|three|four|a pinch|a handful)\s)/i;
  const action = /^(?:add|adjust|arrange|bake|beat|blend|boil|bring|broil|brown|brush|chill|chop|coat|combine|cook|cover|cut|dice|divide|drain|drizzle|dry|dust|fold|form|fry|garnish|grate|grease|grill|heat|knead|lay|let|line|marinate|mash|melt|mince|mix|pat|peel|place|pour|pre-?heat|prepare|reduce|remove|rinse|roast|roll|rub|sauté|saute|sear|season|serve|set|simmer|slice|soak|spread|sprinkle|stir|strain|take|toast|top|toss|transfer|turn|warm|wash|whisk|wrap|in (?:a|an|the)|while|meanwhile|once|then|after|when)\b/i;
  const metadata = /^(?:(?:prep(?:aration)?|cook(?:ing)?|active|total|rest(?:ing)?|chill(?:ing)?|additional)(?: time\b|\s*[:–—-])|servings?\b|serves\b|yield\b|makes\s+\d|calories\b|cuisine\b|course\b|author\b|recipe by\b|published\b|updated\b|jump to recipe\b|print recipe\b|save recipe\b|\d+(?:\.\d+)? (?:from|out of) \d)/i;
  const heading = /^(ingredients?(?: list)?|what you(?:'|’)ll need|directions?|instructions?|steps?|method|preparation|how to make(?: it)?|notes?|recipe notes?|tips|equipment|nutrition(?: facts| information)?)(?:\s*:\s*(.*)|\s*)$/i;

  function linesOf(text) {
    return String(text ?? '')
      .split(/\r\n?|[\n\u2028\u2029]/)
      .map(s => s.trim().replace(/\s+/g, ' ').replace(/^#{1,6} /, '')
        .replace(/^\*\*(.+?)\*\*(:?)$/, '$1$2'))
      .filter(Boolean);
  }

  function sectionFor(name) {
    if (/^(ingredient|what)/i.test(name)) return 'ingredients';
    if (/^(notes?|recipe notes?|tips|equipment|nutrition)/i.test(name)) return 'notes';
    return 'steps';
  }

  window.parseRecipe = function parseRecipe(text) {
    const recipe = { title: '', ingredients: [], steps: [], notes: '', source: '' };
    const notes = [];
    const lines = linesOf(text);
    const sections = lines.map(line => line.match(heading)).filter(Boolean).map(match => sectionFor(match[1]));
    const hasIngredients = sections.includes('ingredients');
    const hasMethod = sections.includes('steps');
    let section = '';
    let expectingMetaValue = false;

    for (let line of lines) {
      const link = line.match(/^(?:(?:source|url|link|recipe)\s*:?\s*)?(https?:\/\/\S+)$/i);
      if (link && !recipe.source) {
        recipe.source = link[1];
        continue;
      }
      if (!section && /^(?:recipes?|title):?$/i.test(line)) continue;

      const header = line.match(heading);
      if (header) {
        const name = header[1];
        expectingMetaValue = false;
        section = sectionFor(name);
        if (/^(equipment|nutrition|tips)/i.test(name)) {
          notes.push(line);
          continue;
        }
        line = header[2] || '';
        if (!line) continue;
      }
      if (section === 'notes') {
        notes.push(line);
        continue;
      }
      if (metadata.test(line) || (expectingMetaValue && quantity.test(line))) {
        notes.push(line);
        expectingMetaValue = /(?:time|servings?|yield|calories):?$/i.test(line);
        continue;
      }
      expectingMetaValue = false;
      const listed = bullet.test(line);
      line = line.replace(bullet, '').replace(bullet, '').trim();
      const labeledStep = stepLabel.test(line);
      const ordered = numbered.test(line);
      const item = line.replace(stepLabel, '').replace(numbered, '').trim();

      if (!section && !recipe.title) {
        const named = /^(?:title|recipe)\s*:/i.test(line) || /:$/.test(line);
        const looksLikeItem = listed || ordered || labeledStep || quantity.test(line)
          || action.test(line) || /^(?:kosher salt|salt|pepper|water|flour|butter)$/i.test(line);
        if (!labeledStep && (named || !looksLikeItem || (hasIngredients && !listed && !ordered))) {
          recipe.title = line.replace(/^(?:title|recipe)\s*:\s*/i, '').replace(/:$/, '').trim();
          continue;
        }
      }
      // Descriptions above an explicit ingredient list belong in notes.
      if (!section && hasIngredients) {
        notes.push(line);
        continue;
      }
      // Prefer a real method heading to a guessed verb boundary. An ingredient
      // might start with a verb, for instance "Brown sugar" or "Dry yeast".
      const instruction = action.test(item) && !/^(?:brown (?:sugar|rice)|dry (?:yeast|wine|mustard)|ground)\b/i.test(item);
      if (labeledStep || (!hasMethod && (instruction || (ordered && section !== 'ingredients')))) {
        section = 'steps';
      }
      if (!section) section = 'ingredients';
      if (!item) continue;
      if (section === 'steps') {
        // Some sites put the entire numbered method on one line.
        recipe.steps.push(...item.split(/\s+(?:Step\s+\d+[.:]|\d+[.)])\s+(?=[A-Z])/));
      } else {
        recipe.ingredients.push(item);
      }
    }
    recipe.notes = notes.join('\n');
    return recipe;
  };
})();
