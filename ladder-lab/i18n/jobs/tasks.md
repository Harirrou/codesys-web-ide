# Part type: tasks (tasks-N)  — read COMMON.md first

Input en/<part>.json: an array of tasks: {id, level, plant, title, brief (HTML), hints[], tests[] (names of the automatic
tests), and some of: fix {complaint, why, real, who} (a broken machine and an operator's complaint), options [{t, why}]
(choices of a fault-finding question and why each is right or wrong), proof, day {who, say}, tags {address: device name},
never [messages shown when a forbidden thing happens], forbid [messages], charts [{title, names {address: name}}]}.

Output: an array of the same tasks with the same fields: id, level and plant unchanged, every text translated, arrays of
the same length in the same order, tags / chart names with the same addresses. When split, each file is an array of whole
tasks.

Rules:
- Each task has a "plant" (its machine id in devices.json): when the task names a device of that machine, use exactly that
  name. Device names in "tags" and in chart "names" use these names when they are the same device.
- Briefs are instructions to a learner: precise, imperative. Keep every HTML tag, address, time, number, instruction name.
- Complaints (fix.complaint, day.say) are spoken by an operator, an electrician, a plant manager or a customer: natural
  spoken language of the workshop, still polite. "who" is the label above it (e.g. "The operator says").
- why / real / proof: the explanation of a trainer: clear and exact.
- Test names are short. Hints: practical, they may quote addresses and code (keep code unchanged).
- Titles: short and catchy like the English, in good language (no literal translation of English puns: find an
  equivalent).
