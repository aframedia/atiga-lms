/**
 * Offline "AI" engine — extractive summarization + quiz generation from
 * lesson text, in pure TypeScript with no network and no external model.
 *
 * This is deliberately honest about what it is: sentence scoring by term
 * frequency, acronym/definition extraction, and template-based question
 * generation. The public surface is small on purpose — `summarize` and
 * `generateQuizQuestions` are the two seams a real LLM can later replace
 * behind one function each, without touching the routes or the frontend.
 */

export interface AiTerm {
  term: string;
  /** Short definition, e.g. an acronym expansion or the clause after "adalah". */
  definition: string;
  /** Where the definition came from: acronym expansion, "adalah" clause, or a sentence. */
  source: "acronym" | "adalah" | "sentence";
  /** Acronym expansion, e.g. "HyperText Markup Language" for HTML. */
  expansion?: string;
}

export interface GeneratedOption {
  option_text: string;
  is_correct: boolean;
}

export interface GeneratedQuestion {
  question_text: string;
  question_type: "single" | "true_false";
  options: GeneratedOption[];
}

export interface QuizGenerationResult {
  questions: GeneratedQuestion[];
  /** Set when no question could be generated, explaining why. */
  reason?: string;
}

/** Indonesian stopwords — excluded from term-frequency scoring and key points. */
const STOPWORDS = new Set([
  "adalah", "yang", "dan", "di", "ke", "dari", "pada", "ini", "itu", "kita",
  "untuk", "dengan", "atau", "juga", "akan", "telah", "sudah", "belum",
  "sangat", "lebih", "paling", "sebagai", "dalam", "antara", "oleh", "karena",
  "saat", "ketika", "sebuah", "suatu", "para", "saya", "kami", "anda", "mereka",
  "dia", "ia", "nya", "pun", "lah", "kah", "tapi", "tetapi", "namun", "agar",
  "supaya", "jika", "kalau", "bila", "hingga", "sampai", "tentang", "secara",
  "dapat", "bisa", "harus", "perlu", "menjadi", "merupakan", "yaitu", "yakni",
  "ada", "tiada", "tidak", "bukan", "saja", "hanya", "lagi", "masih", "serta",
  "maupun", "kemudian", "lalu", "sambil", "sementara", "setelah", "sebelum",
  "selama", "tanpa", "melalui", "terhadap", "bagi", "demi", "per", "tiap",
  "setiap", "semua", "seluruh", "beberapa", "banyak", "sedikit", "satu", "dua",
  "pertama", "kedua", "ketiga", "mengenal", "belajar", "kita", "pelajaran",
]);

/** Split text into sentences, keeping the trailing punctuation. */
export function splitSentences(text: string): string[] {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const matches = clean.match(/[^.!?]+[.!?]+["')\]]?/g);
  if (!matches) return [clean];
  return matches.map((s) => s.trim()).filter(Boolean);
}

/** Lowercase word tokens, punctuation stripped. */
function tokenize(text: string): string[] {
  return (text || "")
    .toLowerCase()
    .replace(/[^a-z0-9\u00c0-\u024f\s-]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 1);
}

function contentWords(text: string): string[] {
  return tokenize(text).filter((w) => !STOPWORDS.has(w));
}

/**
 * Extractive summary: score each sentence by the frequency of its
 * non-stopwords (normalized by sentence length), keep the top
 * `maxSentences` in original order. Returns null for empty input.
 */
export function summarize(
  text: string | null | undefined,
  maxSentences = 3,
): { summary: string; sentences: string[]; keyPoints: string[] } | null {
  const sentences = splitSentences(text || "");
  if (sentences.length === 0) return null;
  if (sentences.length === 1) {
    return { summary: sentences[0], sentences, keyPoints: topTerms(text || "", 5) };
  }
  const freq = new Map<string, number>();
  for (const w of contentWords(text || "")) freq.set(w, (freq.get(w) ?? 0) + 1);
  const scored = sentences.map((s, i) => {
    const words = contentWords(s);
    const score = words.reduce((sum, w) => sum + (freq.get(w) ?? 0), 0) / Math.sqrt(words.length || 1);
    // Slight preference for earlier sentences (topic sentences).
    return { s, i, score: score + (sentences.length - i) * 0.01 };
  });
  const picked = scored
    .sort((a, b) => b.score - a.score)
    .slice(0, Math.max(1, Math.min(maxSentences, sentences.length)))
    .sort((a, b) => a.i - b.i);
  const pickedSentences = picked.map((p) => p.s);
  return {
    summary: pickedSentences.join(" "),
    sentences: pickedSentences,
    keyPoints: topTerms(text || "", 5),
  };
}

/** The most frequent distinctive words — used as key points. */
function topTerms(text: string, n: number): string[] {
  const freq = new Map<string, number>();
  for (const w of contentWords(text)) freq.set(w, (freq.get(w) ?? 0) + 1);
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, n)
    .map(([w]) => w);
}

/**
 * Extract defined terms from a lesson's text:
 *  - acronyms: "HTML (HyperText Markup Language)"
 *  - "X adalah ..." definitions
 *  - other capitalized terms, defined by the sentence they appear in
 * `otherTexts` (e.g. sibling lessons) are only used for distractor pools,
 * not returned as terms of this lesson.
 */
export function extractTerms(
  text: string | null | undefined,
  _otherTexts: string[] = [],
): AiTerm[] {
  const clean = (text || "").replace(/\s+/g, " ").trim();
  if (!clean) return [];
  const byKey = new Map<string, AiTerm>();
  const add = (term: string, definition: string, source: AiTerm["source"], expansion?: string) => {
    const t = term.replace(/\s+/g, " ").trim();
    const d = definition.replace(/\s+/g, " ").trim().replace(/[.;,]+$/, "");
    if (!t || !d || t.toLowerCase() === d.toLowerCase()) return;
    const key = t.toLowerCase();
    const existing = byKey.get(key);
    if (!existing) {
      byKey.set(key, { term: t, definition: d, source, expansion });
      return;
    }
    // Prefer an "adalah" definition over an acronym expansion or a bare
    // sentence; prefer a full sentence over a bare expansion.
    const rank = (s: AiTerm["source"]) => (s === "adalah" ? 2 : s === "sentence" ? 1 : 0);
    if (rank(source) > rank(existing.source) && d.length > existing.definition.length) {
      existing.definition = d;
      existing.source = source;
    }
    if (expansion && !existing.expansion) existing.expansion = expansion;
  };

  // 1. Acronyms: HTML (HyperText Markup Language)
  for (const m of clean.matchAll(/([A-Z][A-Z0-9]{1,})\s*\(([^)]{3,80})\)/g)) {
    add(m[1], m[2], "acronym", m[2].trim());
  }
  // 1b. "TERM (expansion) adalah ..." — the adalah clause is the real
  // definition, the parenthetical is the expansion.
  for (const m of clean.matchAll(
    /([A-Z][A-Z0-9]{1,})\s*\(([^)]{3,80})\)\s+adalah\s+([^.;]{3,160})/g,
  )) {
    add(m[1], m[3], "adalah", m[2].trim());
  }
  // 2. "X adalah ..." — X may itself be an acronym or a multi-word name.
  for (const m of clean.matchAll(
    /([A-Z][A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9 '&-]{0,50}?)\s+adalah\s+([^.;]{3,160})/g,
  )) {
    const subject = m[1].trim();
    // Skip matches whose subject is a sentence fragment, not a name.
    if (subject.split(/\s+/).length > 4) continue;
    if (/^(ini|itu|dia|ia|kita|kami|belajar|mengenal)$/i.test(subject)) continue;
    add(subject, m[2], "adalah");
  }
  // 3. Other capitalized terms (JavaScript, MariaDB, DOM, SQL, ...),
  //    defined by the sentence that mentions them. Parentheticals are
  //    stripped first so an acronym expansion ("HyperText Markup Language")
  //    is not mistaken for standalone terms.
  const sentences = splitSentences(clean);
  for (const raw of sentences) {
    const s = raw.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    for (const m of s.matchAll(/\b([A-Z][A-Za-z]{2,}(?:\s+[A-Z][A-Za-z]{2,})?)\b/g)) {
      const term = m[1].trim();
      const first = term.split(/\s+/)[0];
      if (STOPWORDS.has(first.toLowerCase())) continue;
      if (/^(pada|dalam|untuk|dan|atau|kita|belajar|mengenal)$/i.test(first)) continue;
      // Don't let a sentence-initial word that is just the first word of a
      // sentence become a term unless it looks like a proper name.
      if (s.startsWith(term) && !/^[A-Z]{2,}$/.test(first) && !/^[A-Z][a-z]+(?:\s[A-Z][a-z]+)+$/.test(term)) continue;
      add(term, s, "sentence");
    }
    // 4. Enumerated items after a colon: "…: string, number, boolean, …"
    const colon = s.match(/:\s*([^.;]+)/);
    if (colon) {
      for (const item of colon[1].split(/,| dan /)) {
        const t = item.replace(/[^A-Za-z0-9 ()+-]/g, "").trim();
        if (t && t.length >= 2 && t.length <= 30 && !STOPWORDS.has(t.toLowerCase())) {
          add(t, `Salah satu dari: ${colon[1].trim()}`, "sentence");
        }
      }
    }
  }
  return [...byKey.values()];
}

/** Generic plausible distractors for acronym-expansion questions. */
const GENERIC_EXPANSIONS = [
  "HyperText Transfer Protocol",
  "Cascading Style System",
  "Structured Query Language",
  "Document Object Model",
  "JavaScript Object Notation",
  "Application Programming Interface",
  "HighText Machine Language",
  "Home Tool Markup Language",
  "Database Management System",
  "Operating System Interface",
];

const GENERIC_DEFINITIONS = [
  "Bahasa pemrograman untuk menjalankan program di server.",
  "Sistem manajemen basis data untuk menyimpan dan mengambil data.",
  "Perangkat lunak pengolah gambar dan desain grafis.",
  "Protokol jaringan untuk mengirim email antar server.",
  "Bahasa untuk menulis aplikasi mobile native.",
];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function mcq(questionText: string, correct: string, distractorPool: string[]): GeneratedQuestion | null {
  // Pick 3 distractors that are distinct from the correct answer and from
  // each other — the pool may contain duplicates (e.g. several enumerated
  // terms sharing one "Salah satu dari: ..." definition).
  const seen = new Set([correct.trim().toLowerCase()]);
  const picked: string[] = [];
  for (const d of distractorPool) {
    const key = d.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    picked.push(d.trim());
    if (picked.length === 3) break;
  }
  if (picked.length < 3) return null;
  return {
    question_text: questionText,
    question_type: "single",
    options: shuffle([
      { option_text: correct.trim(), is_correct: true },
      ...picked.map((d) => ({ option_text: d, is_correct: false })),
    ]),
  };
}

/**
 * Generate up to `maxQuestions` quiz questions from a lesson's own text.
 * `courseLessons` are the sibling lessons of the same course (their terms
 * supply distractors); each item is { title, content }.
 * Returns an empty list with a reason when the lesson has no usable terms.
 */
export function generateQuizQuestions(
  lesson: { title: string; content?: string | null },
  courseLessons: { title: string; content?: string | null }[] = [],
  maxQuestions = 5,
): QuizGenerationResult {
  const content = (lesson.content || "").trim();
  if (!content) {
    return { questions: [], reason: "Lesson ini belum memiliki konten, jadi tidak ada materi yang bisa dijadikan soal." };
  }
  const terms = extractTerms(content);
  if (terms.length === 0) {
    return { questions: [], reason: "Konten lesson terlalu pendek atau tidak mengandung istilah yang bisa dijadikan soal." };
  }
  const otherTerms = courseLessons
    .flatMap((l) => extractTerms(l.content || ""))
    .filter((t) => !terms.some((own) => own.term.toLowerCase() === t.term.toLowerCase()));
  const otherDefinitions = otherTerms.map((t) => t.definition);
  const otherExpansions = otherTerms
    .map((t) => t.expansion)
    .filter((e): e is string => Boolean(e));
  const sentences = splitSentences(content);
  const questions: GeneratedQuestion[] = [];

  // (a) Acronym-expansion MCQs.
  for (const term of terms.filter((t) => t.expansion)) {
    if (questions.length >= maxQuestions) break;
    const distractors = shuffle([...otherExpansions, ...GENERIC_EXPANSIONS]);
    const q = mcq(`Apa kepanjangan dari ${term.term}?`, term.expansion as string, distractors);
    if (q) questions.push(q);
  }
  // (b) Definition MCQs.
  for (const term of terms) {
    if (questions.length >= maxQuestions) break;
    if (term.source === "acronym") {
      const q = mcq(
        `Apa itu ${term.term}?`,
        term.definition,
        shuffle([...otherDefinitions, ...GENERIC_DEFINITIONS]),
      );
      if (q) questions.push(q);
    } else if (term.source === "adalah") {
      const q = mcq(
        `Apa yang dimaksud dengan ${term.term}?`,
        term.definition,
        shuffle([...otherDefinitions, ...GENERIC_DEFINITIONS]),
      );
      if (q) questions.push(q);
    } else {
      // Term defined by its sentence: "which statement is true about X?"
      const q = mcq(
        `Manakah pernyataan yang benar tentang ${term.term}?`,
        term.definition,
        shuffle([...sentences.filter((s) => s !== term.definition), ...GENERIC_DEFINITIONS]),
      );
      if (q) questions.push(q);
    }
  }
  // (c) True/false from true statements in the content.
  if (questions.length < maxQuestions && sentences.length > 0 && otherTerms.length > 0) {
    const statement = sentences[0];
    const swapTerm = otherTerms.find((t) => statement.toLowerCase().includes(t.term.toLowerCase()) === false);
    const mentioned = terms.find((t) => statement.includes(t.term));
    if (mentioned && swapTerm) {
      // Replace "TERM (expansion)" as one unit when present, so the false
      // statement does not keep the original term's expansion.
      const withExpansion = mentioned.expansion
        ? statement.replace(`${mentioned.term} (${mentioned.expansion})`, swapTerm.term)
        : statement;
      const falseStatement =
        withExpansion !== statement ? withExpansion : statement.replace(mentioned.term, swapTerm.term);
      if (falseStatement !== statement) {
        questions.push({
          question_text: `Benar atau salah: ${falseStatement}`,
          question_type: "true_false",
          options: shuffle([
            { option_text: "Benar", is_correct: false },
            { option_text: "Salah", is_correct: true },
          ]),
        });
      }
    }
    if (questions.length < maxQuestions) {
      questions.push({
        question_text: `Benar atau salah: ${statement}`,
        question_type: "true_false",
        options: shuffle([
          { option_text: "Benar", is_correct: true },
          { option_text: "Salah", is_correct: false },
        ]),
      });
    }
  }
  const finalQuestions = questions.slice(0, Math.max(1, Math.min(5, maxQuestions)));
  if (finalQuestions.length === 0) {
    return { questions: [], reason: "Konten lesson terlalu pendek atau tidak mengandung istilah yang bisa dijadikan soal." };
  }
  return { questions: finalQuestions };
}
