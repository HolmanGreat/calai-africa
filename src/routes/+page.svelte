
<script lang="ts">
  import { onDestroy } from 'svelte';

  type Nutrition = {
    calories: number | null;
    protein: number | null;
    carbs: number | null;
    fat: number | null;
  };

  type Analysis = {
    recognizedFood: boolean;
    dishName: string;
    description: string;
    servingDescription: string;
    nutrition: Nutrition;
    confidence: 'low' | 'medium' | 'high';
    uncertainties: string[];
    alternatives: string[];
  };

  let selectedFile = $state<File | null>(null);
  let previewUrl = $state('');
  let mealName = $state('');
  let loading = $state(false);
  let error = $state('');
  let result = $state<Analysis | null>(null);

  function handleFileChange(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];

    error = '';
    result = null;

    if (!file) return;

    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];

    if (!allowedTypes.includes(file.type)) {
      error = 'Please choose a JPEG, PNG, or WebP image.';
      input.value = '';
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      error = 'Your image must be 5 MB or smaller.';
      input.value = '';
      return;
    }

    if (previewUrl) URL.revokeObjectURL(previewUrl);

    selectedFile = file;
    previewUrl = URL.createObjectURL(file);
  }

  function removeImage() {
    if (previewUrl) URL.revokeObjectURL(previewUrl);

    selectedFile = null;
    previewUrl = '';
    result = null;
    error = '';
  }

  onDestroy(() => {
    if (previewUrl) URL.revokeObjectURL(previewUrl);
  });

  async function analyzeMeal(event: SubmitEvent) {
    event.preventDefault();

    if (!selectedFile) {
      error = 'Choose a photo of your meal first.';
      return;
    }

    loading = true;
    error = '';
    result = null;

    try {
      const formData = new FormData();
      formData.append('image', selectedFile);
      formData.append('mealName', mealName);

      const response = await fetch('/api/analyze', {
        method: 'POST',
        body: formData
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || 'Meal analysis failed.');
      }

      result = data as Analysis;
    } catch (err) {
      error =
        err instanceof Error
          ? err.message
          : 'Something went wrong. Please try again.';
    } finally {
      loading = false;
    }
  }

  function formatValue(value: number | null): string {
    return value === null ? '—' : Math.round(value).toLocaleString();
  }
</script>

<svelte:head>
  <title>CalAI Africa — Understand Your Plate</title>
  <meta
    name="description"
    content="Estimate the nutrition in Nigerian and Ivorian meals using a photo."
  />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
</svelte:head>

<div class="app">
  <header class="topbar">
    <a class="brand" href="/" aria-label="CalAI Africa home">
      <span class="brand-icon">C</span>
      <span>CalAI <span class="accent">Africa</span></span>
    </a>
    <span class="header-note">Nutrition, made local.</span>
  </header>

  <main>
    <section class="hero">
      <span class="eyebrow">YOUR FOOD. YOUR CULTURE. YOUR HEALTH.</span>
      <h1>Know what's<br />on your <span class="accent">plate.</span></h1>
      <p>
        From jollof rice to attiéké, discover estimated calories and
        macronutrients in the meals you actually eat.
      </p>
    </section>

    <section class="workspace">
      <form class="upload-card" onsubmit={analyzeMeal}>
        <div class="section-heading">
          <div>
            <span class="step">STEP 01</span>
            <h2>Show us your meal</h2>
          </div>
          <span class="photo-icon" aria-hidden="true">↗</span>
        </div>

        {#if previewUrl}
          <div class="preview">
            <img src={previewUrl} alt="Selected meal" />
            <button
              type="button"
              class="remove-button"
              onclick={removeImage}
              aria-label="Remove selected image"
            >
              Remove photo
            </button>
          </div>
        {:else}
          <label class="dropzone">
            <span class="upload-icon" aria-hidden="true">↑</span>
            <strong>Upload a meal photo</strong>
            <span>Choose a photo from your device</span>
            <span class="file-note">JPEG, PNG or WebP · Max 5 MB</span>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onchange={handleFileChange}
            />
          </label>
        {/if}

        <label class="field-label" for="meal-name">
          Meal name <span>(optional)</span>
        </label>
        <input
          id="meal-name"
          class="meal-input"
          type="text"
          placeholder="e.g. Jollof rice, ayamase, garba..."
          maxlength="150"
          bind:value={mealName}
        />

        {#if error}
          <p class="error-message" role="alert">{error}</p>
        {/if}

        <button
          class="analyze-button"
          type="submit"
          disabled={loading || !selectedFile}
        >
          {#if loading}
            <span class="spinner"></span>
            Analyzing your meal...
          {:else}
            Analyze my meal <span aria-hidden="true">→</span>
          {/if}
        </button>

        <p class="privacy-note">
          Your photo is sent securely to the analysis service to estimate
          nutrition.
        </p>
      </form>

      <section class="results-card" aria-live="polite">
        <div class="section-heading">
          <div>
            <span class="step">STEP 02</span>
            <h2>Nutrition breakdown</h2>
          </div>
          <span class="result-icon" aria-hidden="true">✳</span>
        </div>

        {#if loading}
          <div class="empty-state">
            <div class="loading-orbit"></div>
            <h3>Taking a closer look</h3>
            <p>Identifying the food and estimating its nutrition.</p>
          </div>
        {:else if result && result.recognizedFood}
          <div class="dish-heading">
            <span class="dish-label">IDENTIFIED MEAL</span>
            <h3>{result.dishName}</h3>
            <p>{result.description}</p>
          </div>

          <div class="calorie-panel">
            <span>Estimated energy</span>
            <div class="calorie-value">
              {formatValue(result.nutrition.calories)}
              <span>kcal</span>
            </div>
          </div>

          <div class="macro-grid">
            <div class="macro">
              <span class="macro-dot protein"></span>
              <span class="macro-name">Protein</span>
              <strong>{formatValue(result.nutrition.protein)} g</strong>
            </div>
            <div class="macro">
              <span class="macro-dot carbs"></span>
              <span class="macro-name">Carbs</span>
              <strong>{formatValue(result.nutrition.carbs)} g</strong>
            </div>
            <div class="macro">
              <span class="macro-dot fat"></span>
              <span class="macro-name">Fat</span>
              <strong>{formatValue(result.nutrition.fat)} g</strong>
            </div>
          </div>

          <div class="assumptions">
            <h4>Portion assumptions</h4>
            <p>{result.servingDescription}</p>
          </div>

          <div class="confidence-row">
            <span>Estimate confidence</span>
            <span class="confidence">{result.confidence}</span>
          </div>

          {#if result.uncertainties.length > 0}
            <div class="assumptions">
              <h4>What could affect accuracy?</h4>
              <ul>
                {#each result.uncertainties as item}
                  <li>{item}</li>
                {/each}
              </ul>
            </div>
          {/if}

          {#if result.alternatives.length > 0}
            <div class="assumptions">
              <h4>Other possible identifications</h4>
              <ul>
                {#each result.alternatives as item}
                  <li>{item}</li>
                {/each}
              </ul>
            </div>
          {/if}

          <p class="disclaimer">
            These are AI-generated estimates, not measured nutritional values.
            Actual nutrition depends on portion size, ingredients and cooking
            methods.
          </p>
        {:else if result && !result.recognizedFood}
          <div class="empty-state">
            <span class="empty-icon">?</span>
            <h3>We couldn't identify the meal</h3>
            <p>
              Try a clearer photo showing the food, or enter the meal name
              before analyzing again.
            </p>
          </div>
        {:else}
          <div class="empty-state">
            <span class="empty-icon">✳</span>
            <h3>Your results will appear here</h3>
            <p>
              Upload a photo to see estimated calories, protein,
              carbohydrates and fat.
            </p>
          </div>
        {/if}
      </section>
    </section>

    <p class="footer-note">
      Built for the diversity of African food. Nutrition estimates are for
      informational purposes only and are not medical advice.
    </p>
  </main>
</div>

<style>
  :global(*) {
    box-sizing: border-box;
  }

  :global(body) {
    margin: 0;
    background: #f7f8f5;
    color: #18251d;
    font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont,
      "Segoe UI", sans-serif;
  }

  :global(button),
  :global(input) {
    font: inherit;
  }

  .app {
    min-height: 100vh;
  }

  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 20px max(6%, calc((100vw - 1180px) / 2));
    border-bottom: 1px solid #e7e9e3;
    background: #fff;
  }

  .brand {
    display: inline-flex;
    align-items: center;
    gap: 10px;
    color: inherit;
    font-size: 19px;
    font-weight: 800;
    text-decoration: none;
    letter-spacing: -0.6px;
  }

  .brand-icon {
    display: grid;
    width: 34px;
    height: 34px;
    place-items: center;
    border-radius: 11px;
    background: #1d593b;
    color: #fff;
  }

  .accent {
    color: #27794b;
  }

  .header-note {
    color: #6c766e;
    font-size: 13px;
  }

  main {
    width: min(1100px, 88%);
    margin: 0 auto;
  }

  .hero {
    max-width: 650px;
    padding: 64px 0 42px;
  }

  .eyebrow,
  .step,
  .dish-label {
    color: #33764d;
    font-size: 10px;
    font-weight: 800;
    letter-spacing: 1.5px;
  }

  h1 {
    margin: 15px 0;
    font-size: clamp(42px, 6vw, 68px);
    font-weight: 800;
    letter-spacing: -3.5px;
    line-height: 1.04;
  }

  .hero > p {
    max-width: 510px;
    color: #657067;
    font-size: 16px;
    line-height: 1.75;
  }

  .workspace {
    display: grid;
    grid-template-columns: 1fr 1fr;
    align-items: start;
    gap: 22px;
  }

  .upload-card,
  .results-card {
    min-width: 0;
    padding: 25px;
    border: 1px solid #e6e9e2;
    border-radius: 20px;
    background: #fff;
    box-shadow: 0 8px 32px rgb(23 45 29 / 4%);
  }

  .section-heading {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 22px;
  }

  h2 {
    margin: 7px 0 0;
    font-size: 21px;
    letter-spacing: -0.7px;
  }

  .photo-icon,
  .result-icon {
    color: #33764d;
    font-size: 24px;
  }

  .dropzone {
    display: flex;
    min-height: 220px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 22px;
    border: 1.5px dashed #cbd7cd;
    border-radius: 14px;
    background: #fafcf9;
    text-align: center;
    cursor: pointer;
  }

  .dropzone input {
    width: 100%;
    max-width: 240px;
    font-size: 12px;
  }

  .upload-icon,
  .empty-icon {
    display: grid;
    width: 43px;
    height: 43px;
    place-items: center;
    border-radius: 14px;
    background: #eaf4ec;
    color: #27794b;
    font-size: 24px;
  }

  .dropzone strong {
    font-size: 15px;
  }

  .dropzone > span:not(.upload-icon) {
    color: #69746b;
    font-size: 12px;
  }

  .dropzone .file-note {
    margin-top: 5px;
    font-size: 10px;
  }

  .preview {
    position: relative;
    overflow: hidden;
    border-radius: 14px;
    background: #f1f4ef;
  }

  .preview img {
    display: block;
    width: 100%;
    max-height: 310px;
    object-fit: contain;
  }

  .remove-button {
    display: block;
    width: 100%;
    padding: 11px;
    border: 0;
    background: #f0f3ef;
    color: #34513c;
    cursor: pointer;
    font-size: 12px;
  }

  .field-label {
    display: block;
    margin: 22px 0 9px;
    font-size: 12px;
    font-weight: 700;
  }

  .field-label span {
    color: #8b938c;
    font-weight: 400;
  }

  .meal-input {
    width: 100%;
    padding: 13px 14px;
    border: 1px solid #e1e6df;
    border-radius: 10px;
    outline-color: #43885a;
    background: #fff;
    font-size: 13px;
  }

  .analyze-button {
    display: flex;
    width: 100%;
    align-items: center;
    justify-content: center;
    gap: 12px;
    margin-top: 18px;
    padding: 15px;
    border: 0;
    border-radius: 11px;
    background: #205c3a;
    color: white;
    cursor: pointer;
    font-size: 14px;
    font-weight: 700;
  }

  .analyze-button:disabled {
    background: #a9b9ac;
    cursor: not-allowed;
  }

  .privacy-note,
  .disclaimer {
    color: #7a837b;
    font-size: 10px;
    line-height: 1.7;
  }

  .privacy-note {
    margin-bottom: 0;
    text-align: center;
  }

  .error-message {
    color: #b42318;
    font-size: 12px;
    line-height: 1.5;
  }

  .empty-state {
    display: flex;
    min-height: 330px;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    padding: 24px;
    text-align: center;
  }

  .empty-state h3 {
    margin: 17px 0 8px;
    font-size: 16px;
  }

  .empty-state p {
    max-width: 270px;
    margin: 0;
    color: #788179;
    font-size: 12px;
    line-height: 1.8;
  }

  .loading-orbit {
    width: 40px;
    height: 40px;
    border: 3px solid #e0ede2;
    border-top-color: #27794b;
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }

  @keyframes spin {
    to {
      transform: rotate(360deg);
    }
  }

  .dish-heading {
    margin-bottom: 18px;
  }

  .dish-heading h3 {
    margin: 7px 0;
    font-size: 22px;
    letter-spacing: -0.6px;
  }

  .dish-heading p {
    margin: 0;
    color: #6c766e;
    font-size: 12px;
    line-height: 1.6;
  }

  .calorie-panel {
    padding: 18px;
    border: 1px solid #e1eee3;
    border-radius: 13px;
    background: #f3f8f2;
  }

  .calorie-panel > span {
    color: #647268;
    font-size: 11px;
  }

  .calorie-value {
    margin-top: 6px;
    font-size: 35px;
    font-weight: 800;
    letter-spacing: -1.5px;
  }

  .calorie-value span {
    color: #67746a;
    font-size: 13px;
    font-weight: 500;
    letter-spacing: 0;
  }

  .macro-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 9px;
    margin: 13px 0 22px;
  }

  .macro {
    display: flex;
    min-width: 0;
    flex-direction: column;
    gap: 7px;
    padding: 13px 10px;
    border: 1px solid #edf0eb;
    border-radius: 11px;
  }

  .macro-dot {
    width: 7px;
    height: 7px;
    border-radius: 50%;
  }

  .protein {
    background: #4d82c3;
  }

  .carbs {
    background: #e6aa48;
  }

  .fat {
    background: #d67d67;
  }

  .macro-name {
    color: #758078;
    font-size: 11px;
  }

  .macro strong {
    font-size: 15px;
    overflow-wrap: anywhere;
  }

  .assumptions {
    margin: 18px 0;
  }

  .assumptions h4 {
    margin: 0 0 8px;
    font-size: 12px;
  }

  .assumptions p,
  .assumptions li {
    color: #68736a;
    font-size: 11px;
    line-height: 1.8;
  }

  .assumptions p {
    margin: 0;
  }

  .assumptions ul {
    margin: 0;
    padding-left: 18px;
  }

  .confidence-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 14px 0;
    border-top: 1px solid #edf0eb;
    border-bottom: 1px solid #edf0eb;
    font-size: 11px;
  }

  .confidence {
    text-transform: capitalize;
    color: #27794b;
    font-weight: 700;
  }

  .footer-note {
    padding: 30px 0;
    color: #828b82;
    font-size: 11px;
    line-height: 1.7;
    text-align: center;
  }

  @media (max-width: 760px) {
    main {
      width: 92%;
    }

    .topbar {
      padding: 15px 4%;
    }

    .header-note {
      font-size: 11px;
    }

    .hero {
      padding: 46px 0 30px;
    }

    h1 {
      letter-spacing: -2px;
    }

    .hero > p {
      font-size: 14px;
    }

    .workspace {
      grid-template-columns: 1fr;
    }

    .upload-card,
    .results-card {
      padding: 20px;
    }
  }
</style>
