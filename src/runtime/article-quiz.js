const VERSION = 2;

export function selectQuizResult(config, score, total) {
  const entries = Array.isArray(config?.scores) ? config.scores : [];
  const selected = entries.find((entry) => {
    const min = Number(entry?.min);
    if (!Number.isFinite(min) || score < min) return false;

    const rawMax = entry?.max;
    if (rawMax === undefined || rawMax === null || rawMax === '') return true;

    const max = Number(rawMax);
    return Number.isFinite(max) && score <= max;
  });

  return selected || {
    title: `${score} из ${total}`,
    desc: score === total ? 'Все ответы верны.' : 'Вернитесь к отмеченным разделам и попробуйте ещё раз.',
  };
}

export function normalizeQuizExplanation(explanationData) {
  if (typeof explanationData === 'string') {
    return { short: explanationData.trim(), full: '' };
  }

  const short = String(explanationData?.short || '').trim();
  const rawFull = String(explanationData?.full || '').trim();
  const full = rawFull && rawFull !== short ? rawFull : '';
  return { short, full };
}

/* GBS-QUIZ-LITERAL-MARKUP: quiz data embeds typographic markup (<em>,
   <span>), but the runtime assigned it via textContent, so readers saw the
   literal tags. Render through an escape-first allowlist: everything is
   escaped first, then ONLY attribute-free em/strong/b/i/u/span tags are
   re-allowed; every other tag stays escaped text. No raw innerHTML of
   unescaped source ever happens. */
const QUIZ_RICH_TAGS = ['em', 'strong', 'b', 'i', 'u', 'span'];

export function renderQuizRich(el, raw) {
  const escaped = String(raw)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
  el.innerHTML = escaped.replace(/&lt;(\/?)([a-zA-Z]+)([^&]*?)&gt;/g, (match, slash, tag) => {
    const name = tag.toLowerCase();
    if (!QUIZ_RICH_TAGS.includes(name)) return match;
    return slash ? `</${name}>` : `<${name}>`;
  });
}

function buildQuiz(placeholder, config) {
  if (placeholder.dataset.gbQuizReady === '1') return;
  const questions = Array.isArray(config?.questions)
    ? config.questions.filter((item) => item && Array.isArray(item.options) && item.options.length >= 2)
    : [];
  if (!questions.length) return;

  placeholder.dataset.gbQuizReady = '1';
  placeholder.classList.add('gb-quiz-host');
  const launch = document.createElement('button');
  launch.type = 'button';
  launch.id = 'quizLaunch';
  launch.className = 'quiz-launch';
  launch.textContent = 'Начать проверку';
  const panel = document.createElement('section');
  panel.className = 'quiz-wrapper';
  panel.hidden = true;
  panel.setAttribute('aria-live', 'polite');
  placeholder.replaceChildren(launch, panel);

  let index = 0;
  let score = 0;

  function emitRendered() {
    document.dispatchEvent(new CustomEvent('gb:quiz-rendered', { detail: { root: panel } }));
  }

  function renderResult() {
    const result = selectQuizResult(config, score, questions.length);
    panel.replaceChildren();
    const progress = document.createElement('p');
    progress.className = 'quiz-progress';
    progress.textContent = `Результат: ${score} из ${questions.length}`;
    const title = document.createElement('h3');
    title.id = 'quizQuestion';
    renderQuizRich(title, result.title || `${score} из ${questions.length}`);
    const description = document.createElement('p');
    description.className = 'quiz-result-copy';
    renderQuizRich(description, result.desc || '');
    const again = document.createElement('button');
    again.type = 'button';
    again.className = 'quiz-next';
    again.textContent = 'Пройти ещё раз';
    again.addEventListener('click', () => {
      index = 0;
      score = 0;
      renderQuestion();
    });

    panel.appendChild(progress);
    if (result.badge) {
      const badge = document.createElement('span');
      badge.className = 'quiz-result-badge quiz-score-badge';
      badge.setAttribute('aria-hidden', 'true');
      badge.textContent = String(result.badge);
      panel.appendChild(badge);
    }
    panel.append(title, description, again);
    emitRendered();
  }

  function renderQuestion() {
    if (index >= questions.length) return renderResult();
    const question = questions[index];
    panel.replaceChildren();
    const progress = document.createElement('p');
    progress.className = 'quiz-progress';
    progress.textContent = `Вопрос ${index + 1} из ${questions.length}`;
    const title = document.createElement('h3');
    title.id = 'quizQuestion';
    renderQuizRich(title, question.question || 'Вопрос');
    const options = document.createElement('div');
    options.className = 'quiz-options';
    options.setAttribute('role', 'group');
    options.setAttribute('aria-labelledby', 'quizQuestion');
    panel.append(progress, title, options);

    question.options.forEach((option, optionIndex) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'quiz-option';
      renderQuizRich(button, option);
      button.addEventListener('click', () => {
        const correctIndex = Number(question.correct);
        const correct = optionIndex === correctIndex;
        if (correct) score += 1;
        options.querySelectorAll('.quiz-option').forEach((candidate, candidateIndex) => {
          candidate.disabled = true;
          candidate.classList.toggle('is-correct', candidateIndex === correctIndex);
          candidate.classList.toggle('is-incorrect', candidateIndex === optionIndex && !correct);
        });
        const feedback = document.createElement('div');
        feedback.className = `quiz-feedback ${correct ? 'is-correct' : 'is-incorrect'}`;
        const feedbackTitle = document.createElement('strong');
        feedbackTitle.textContent = correct ? 'Верно' : 'Неверно';
        feedback.appendChild(feedbackTitle);

        const explanation = normalizeQuizExplanation(question.explanation);
        if (explanation.short) {
          const shortExplanation = document.createElement('p');
          shortExplanation.className = 'quiz-explanation quiz-explanation--short quiz-explanation-short';
          renderQuizRich(shortExplanation, explanation.short);
          feedback.appendChild(shortExplanation);
        }
        if (explanation.full) {
          const fullExplanation = document.createElement('p');
          fullExplanation.className = 'quiz-explanation quiz-explanation--full quiz-explanation-full';
          renderQuizRich(fullExplanation, explanation.full);
          feedback.appendChild(fullExplanation);
        }

        if (question.sourceRef?.href) {
          const source = document.createElement('a');
          source.href = String(question.sourceRef.href);
          source.textContent = String(question.sourceRef.label || 'Вернуться к разделу');
          feedback.appendChild(source);
        }
        const next = document.createElement('button');
        next.type = 'button';
        next.className = 'quiz-next';
        next.textContent = index + 1 < questions.length ? 'Следующий вопрос' : 'Показать результат';
        next.addEventListener('click', () => {
          index += 1;
          renderQuestion();
        });
        panel.append(feedback, next);
        next.focus({ preventScroll: true });
        emitRendered();
      }, { once: true });
      options.appendChild(button);
    });
    emitRendered();
  }

  launch.addEventListener('click', () => {
    launch.hidden = true;
    panel.hidden = false;
    renderQuestion();
    // Scroll synchronously so newly rendered options never glide under an immediate click/tap.
    panel.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  });
}

export function initQuizzes(scope = document) {
  // W121: the unified Analytics study owns article+series quiz on series routes.
  // Non-series / excluded pages retain this original inline quiz unchanged.
  if (document.getElementById('gbAnalyticsStudy')) return;
  const root = scope?.querySelectorAll ? scope : document;
  const config = window.SITE_CONFIG?.quiz;
  if (!Array.isArray(config?.questions) || !config.questions.length) return;
  root.querySelectorAll('#quizPlaceholder').forEach((placeholder) => buildQuiz(placeholder, config));
}

export function installArticleQuiz() {
  if (window.GBArticleQuiz?.version === VERSION) return window.GBArticleQuiz;
  initQuizzes(document);
  window.GBArticleQuiz = Object.freeze({ version: VERSION, init: initQuizzes });
  return window.GBArticleQuiz;
}
