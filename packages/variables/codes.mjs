// The codes @rulecad/variables's findings and refusals carry, each with the levels it is given at ('refused' for an error
// that refuses the input), what it means and what to do about it. A program reads them here
// (import { codes } from '@rulecad/variables/codes'); people read them on the kit's page of finding codes,
// docs/guides/finding-codes.md, which is written from this file. scripts/codes.mjs holds this list to the package's
// source: a code the source gives that is not here, or one here that it no longer gives, fails test/codes.test.mjs.

/**
 * The codes @rulecad/variables' findings carry, by code: the levels each is given at, what it means and what to do
 * about it.
 * @type {Record<string, { levels: string[], meaning: string, fix: string, anchor?: string }>}
 */
export const codes = {
  'rules.async': {
    levels: ['refused'],
    meaning: 'The load function gave a promise for a rule set: load must give the set itself.',
    fix: 'Fetch the set first, and hand it in as sets.<name>.',
  },
  'rules.checked': {
    levels: ['fail'],
    meaning: "A rule's (or a variant's) checked date is not a real date of the form YYYY-MM-DD, or lies ahead.",
    fix: 'Write the day the figure was last checked against its source, as YYYY-MM-DD.',
  },
  'rules.choice': {
    levels: ['fail'],
    meaning: 'A rule whose vocabulary gives a list of choices holds a value that is not one of them.',
    fix: 'Use one of the choices the finding lists.',
  },
  'rules.clash': {
    levels: ['refused'],
    meaning: 'Two rule sets read as one name in an expression (a _ reads as a -), so set.rule could mean either.',
    fix: 'Use one of them, or rename one file.',
  },
  'rules.interface': {
    levels: ['fail'],
    meaning: "A rule set's interface names one of its own rules that it does not have.",
    fix: 'Name a rule the set has, or add the rule.',
  },
  'rules.kind': {
    levels: ['fail'],
    meaning: "A rule's (or a variant's) kind is not one the kit knows (spec, measured, estimate and the like).",
    fix: 'Give one of the kinds the finding lists.',
  },
  'rules.list': {
    levels: ['fail'],
    meaning:
      'A rule that is a list (or points) is given as one value, or the other way round, or with a count of numbers that is not whole points.',
    fix: 'Give "value": [ … ] for a list, with whole points; one number for one value.',
  },
  'rules.missing': {
    levels: ['refused', 'fail'],
    meaning: 'A rule set in uses (or the printer that "printer" names, or a rule a part needs) is not there.',
    fix: 'Give the printer option, hand the set in as sets.<name>, give a load function, or add the rule the part needs.',
  },
  'rules.name': {
    levels: ['fail'],
    meaning:
      "A rule's name is not in the vocabulary (packages/rules/vocabulary.json), whose names say the same thing in every set.",
    fix: "Use the vocabulary's name for it, or add the name to the vocabulary.",
  },
  'rules.near': {
    levels: ['fail'],
    meaning: 'Two rules that the vocabulary holds near each other are not.',
    fix: 'Check both figures against their sources; one is likely a slip.',
  },
  'rules.order': {
    levels: ['fail'],
    meaning: 'A list that must rise, or rules that must be larger one than the next, are out of order.',
    fix: 'Put the values in order, or check the figure the finding names for a slip.',
  },
  'rules.part': {
    levels: ['fail'],
    meaning: "A rule set's part is not one of the parts the vocabulary knows.",
    fix: 'Give one of the parts the finding lists.',
  },
  'rules.range': {
    levels: ['fail'],
    meaning: "A rule's low or high is not a number, or does not hold its value.",
    fix: "Give low below and high above the value, in the rule's unit.",
  },
  'rules.says': {
    levels: ['fail'],
    meaning: 'A rule does not say what it is: its "rule" text is missing or too short.',
    fix: 'Write what the figure is in "rule", in plain words.',
  },
  'rules.sense': {
    levels: ['fail'],
    meaning: "A rule's value lies outside the range the vocabulary holds sensible for it: likely a slip.",
    fix: 'Check the figure and its unit against the source.',
  },
  'rules.shape': {
    levels: ['refused', 'fail'],
    meaning: 'A rule set has no "rules".',
    fix: 'Give the set its rules, as { "rules": { name: { value, unit, rule, source, kind } } }.',
  },
  'rules.source': {
    levels: ['fail'],
    meaning: 'A rule (or a variant) has no source: where its value comes from.',
    fix: 'Give the source: a link, a document, or the measurement.',
  },
  'rules.unit': {
    levels: ['fail'],
    meaning: "A rule's unit is missing, unknown, or not the one the vocabulary gives that name.",
    fix: 'Give the unit the finding names: "" for a plain number, such as a count or a ratio, and "deg" for an angle.',
  },
  'rules.value': {
    levels: ['fail'],
    meaning: 'A rule has no value, or a list with an entry that is not a number.',
    fix: 'Give the value.',
  },
  'rules.variant': {
    levels: ['fail'],
    meaning: 'A variant changes a rule the set does not have.',
    fix: 'Name a rule of the set in the variant, or add the rule.',
  },
  'set.fixed': {
    levels: ['refused'],
    meaning: 'A variable was set that its rule fixes: only variables with a tweak range can be set.',
    fix: 'Give the variable a tweak range, or change the rule it reads.',
  },
  'set.range': {
    levels: ['refused'],
    meaning: 'A variable was set outside its tweak range, or to something that is not a number.',
    fix: 'Give a number in figures within the range the message names.',
  },
  'set.unknown': {
    levels: ['refused'],
    meaning: 'A variable was set that the design does not have.',
    fix: 'Use one of the variables the message lists.',
  },
  'var.choice': {
    levels: ['refused'],
    meaning: 'A name or text variable is given a value it may not hold: none of its names, or a text too long for it.',
    fix: 'Give one of the names the message lists, or a shorter text.',
  },
  'var.clash': {
    levels: ['refused'],
    meaning: 'A name is both a rule set in uses and a variable.',
    fix: 'Rename the variable, so each name means one thing.',
  },
  'var.cycle': {
    levels: ['refused'],
    meaning: 'A variable refers back to itself, through others or directly.',
    fix: 'Break the loop: work one of them out from rules alone.',
  },
  'var.expression': {
    levels: ['refused'],
    meaning: 'An expression cannot be read, or comes to no number (a division by 0).',
    fix: 'Correct the expression the message quotes.',
  },
  'var.input': {
    levels: ['refused'],
    meaning: "One of the package's functions was called with nothing, or the wrong kind of thing, where it reads one.",
    fix: 'Give what the message asks.',
  },
  'var.list': {
    levels: ['refused'],
    meaning:
      'A variable holds a list, which only a rule in a rule set may, or an expression uses a list as if it were a number.',
    fix: 'Put the list in a rule set, and read it in the design as v.<set>.<rule>; in an expression, take its min or max.',
  },
  'var.name': {
    levels: ['refused'],
    meaning: 'A variable, rule or rule set has a name every object already carries, so its value would be lost.',
    fix: "Give it another name (or rename the rule set's file).",
  },
  'var.range': {
    levels: ['refused'],
    meaning: "An expression reads a rule's low or high, and the rule gives no range.",
    fix: "Read the rule's value instead, or give the rule a range.",
  },
  'var.text': {
    levels: ['refused'],
    meaning: 'A variable is text, not a number, so it cannot be worked out with.',
    fix: 'Give a number, or read the text where text is wanted.',
  },
  'var.too-long': {
    levels: ['refused'],
    meaning: 'An expression is too long to work out.',
    fix: 'Split it into variables of its own.',
  },
  'var.tweak': {
    levels: ['refused'],
    meaning: "A tweak range's end is not a plain number.",
    fix: 'Write the figure itself: an expression is not worked out there.',
  },
  'var.unknown': {
    levels: ['refused'],
    meaning: 'An expression names a variable that is not there.',
    fix: 'Correct the name (the message offers the nearest), or add the variable.',
  },
  'var.unknown-rule': {
    levels: ['refused'],
    meaning: 'An expression names a rule that its set does not have, or a rule name that is not <set>.<rule>.',
    fix: 'Correct the name (the message offers the nearest).',
  },
  'var.unknown-set': {
    levels: ['refused'],
    meaning: 'An expression names a rule set that is not in uses.',
    fix: 'Add the set to uses, or correct the name (the message offers the nearest).',
  },
  'var.value': {
    levels: ['refused'],
    meaning: 'A variable has no value.',
    fix: 'Give it a value: a number, an expression or a rule.',
  },
};
