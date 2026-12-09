export type Step = {
  action: string;
  doneWhen: string;
};

const LAB_SEQUENCE: Step[] = [
  {
    action: "Paste the results table into your draft.",
    doneWhen: "The results table is in the draft.",
  },
  {
    action: "Write one sentence under the table about what the numbers show.",
    doneWhen: "One sentence is under the table.",
  },
  {
    action: "Write the introduction.",
    doneWhen: "A rough introduction is in the draft.",
  },
  {
    action: "Add the method as three short steps.",
    doneWhen: "Three method steps are in the draft.",
  },
  {
    action: "Read the draft once and fix one unclear sentence.",
    doneWhen: "One sentence is clearer than it was.",
  },
  {
    action: "Export the draft and open the submission page.",
    doneWhen: "The file and the submission page are both open.",
  },
];

export function suggestStart(puttingOff: string): Step & { finishLine: string } {
  const raw = puttingOff.trim().replace(/\s+/g, " ");

  if (/lab\s*report/i.test(raw)) {
    return {
      finishLine: "Lab report submitted.",
      ...LAB_SEQUENCE[0],
    };
  }

  if (/introduction/i.test(raw)) {
    return {
      finishLine: "Introduction written.",
      action: "Write the introduction.",
      doneWhen: "A rough introduction is in the draft.",
    };
  }

  const finishLine = finishLineFor(raw);
  const action = firstActionFor(raw);
  return { finishLine, action, doneWhen: doneWhenFor(action) };
}

export function shrinkFrom(root: string, step: number): Step {
  const chain = chainFor(root);
  const index = (Math.max(step, 1) - 1) % chain.length;
  return chain[index];
}

export function suggestNext(input: { puttingOff: string; finishLine: string; completedCount: number }): Step {
  if (/lab\s*report/i.test(input.puttingOff) || /lab report/i.test(input.finishLine)) {
    if (input.completedCount < LAB_SEQUENCE.length) {
      return LAB_SEQUENCE[input.completedCount];
    }
    return {
      action: "Fix one formatting issue, then stop.",
      doneWhen: "That one issue is fixed.",
    };
  }

  const pool = [
    {
      action: "Add the next missing piece in one rough paragraph.",
      doneWhen: "That paragraph is in the document.",
    },
    {
      action: "Find the requirement you were avoiding and write what’s left in one line.",
      doneWhen: "What’s left is written down.",
    },
    {
      action: "Read the last thing you wrote and add the next sentence.",
      doneWhen: "One new sentence is there.",
    },
  ];
  return pool[input.completedCount % pool.length];
}

export function normalizeUrl(value: string): string | null {
  const trimmed = value.trim();
  if (!trimmed) return null;
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    return url.toString();
  } catch {
    return null;
  }
}

function chainFor(root: string): Step[] {
  if (/introduction/i.test(root)) {
    return [
      {
        action: "Write one rough sentence about the experiment.",
        doneWhen: "One rough sentence is in the draft.",
      },
      {
        action: "Find the experiment aim in your lab notes and paste it into the draft.",
        doneWhen: "The experiment aim is pasted into the draft.",
      },
      {
        action: "Type the heading “Introduction” and stop there.",
        doneWhen: "The heading is in the draft.",
      },
    ];
  }

  if (/results table/i.test(root)) {
    return [
      {
        action: "Open the draft and click where the results table should go.",
        doneWhen: "The cursor is in that spot.",
      },
      {
        action: "Copy only the column headings and paste those into the draft.",
        doneWhen: "The headings are in the draft.",
      },
      {
        action: "Open the results file and put it beside the draft.",
        doneWhen: "Both files are open together.",
      },
    ];
  }

  return [easier(root), ...otherWaysIn()];
}

function easier(root: string): Step {
  if (/^write\b/i.test(root)) {
    return {
      action: "Write one rough sentence. It can be bad.",
      doneWhen: "One sentence is written.",
    };
  }
  if (/^(paste|copy)\b/i.test(root)) {
    return {
      action: "Open both files and copy a single line.",
      doneWhen: "One line is copied over.",
    };
  }
  if (/^read\b/i.test(root)) {
    return {
      action: "Read the first paragraph only.",
      doneWhen: "The first paragraph has been read.",
    };
  }
  if (/^(email|send|reply|message)\b/i.test(root)) {
    return {
      action: "Write the first sentence. Don’t send it yet.",
      doneWhen: "The first sentence is in the draft.",
    };
  }
  return {
    action: "Open your work and make the smallest visible change.",
    doneWhen: "One small change is visible.",
  };
}

function otherWaysIn(): Step[] {
  return [
    {
      action: "Find one fact you already have and paste it in. Leave the rest.",
      doneWhen: "That fact is in the document.",
    },
    {
      action: "Add a heading for this part and leave the rest blank.",
      doneWhen: "The heading is in the document.",
    },
    {
      action: "Open your work and write a five-word placeholder.",
      doneWhen: "Five words are in the document.",
    },
  ];
}

function finishLineFor(raw: string): string {
  let core = raw
    .replace(/^(please\s+)?(i need to|i have to|i should|need to|have to)\s+/i, "")
    .replace(/^(finish|complete|submit|do|start)\s+/i, "")
    .replace(/^(my|the|a|an)\s+/i, "")
    .replace(/[.?!]+$/g, "")
    .trim();

  if (!core) core = raw.replace(/[.?!]+$/g, "").trim();
  const titled = core.charAt(0).toUpperCase() + core.slice(1);

  if (/report|essay|paper|assignment|homework|application/i.test(core)) {
    return `${titled} submitted.`;
  }
  if (/email|message/i.test(core)) return `${titled} sent.`;
  return `${titled} finished.`;
}

function firstActionFor(raw: string): string {
  if (/email|message/i.test(raw)) return "Write the first sentence of the message.";
  if (/read/i.test(raw)) return "Open it and read the first paragraph.";
  if (/slide|deck|presentation/i.test(raw)) return "Open the deck and write the title on the first slide.";
  return "Open your work and write one rough sentence about it.";
}

function doneWhenFor(action: string): string {
  if (/first sentence/i.test(action)) return "That sentence is in the draft.";
  if (/first paragraph/i.test(action)) return "The first paragraph has been read.";
  if (/title/i.test(action)) return "The title is on the first slide.";
  return "That sentence is in the document.";
}
