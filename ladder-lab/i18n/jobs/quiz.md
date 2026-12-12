# Part type: quiz questions (quiz-N)  — read COMMON.md first

Input en/<part>.json: an array of questions {bank, i, q, a [4 answers], why}. bank QUIZ = concept questions, QUIZ_IV =
job-interview questions, QUIZ_NET = industrial networks.

Output: an array with the same {bank, i} (unchanged) and translated q, a (the same 4 answers in the SAME ORDER: the
position of the right answer must not change), why.

Rules:
- A wrong answer must stay plausible, and must not become obviously shorter or longer than the right one: keep the lengths
  of the four answers balanced as in English.
- Interview questions: the words a recruiter of your country would use. "why" is the model answer and explanation:
  clear, exact, short.
- Keep addresses, instruction names, numbers, units, code.
