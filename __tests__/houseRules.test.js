import {
  formatAdditionalRules,
  formatHouseRules,
  normalizeAdditionalRulesText,
  toHouseRuleSelection,
} from '../src/utils/houseRules';

describe('formatHouseRules', () => {
  it('maps picker ids to labels', () => {
    expect(formatHouseRules(['no_smoking', 'quiet_hours'])).toEqual([
      'No Smoking',
      'Quiet Hours (10 PM - 8 AM)',
    ]);
  });

  it('dedupes ids, legacy labels and server labels for the same rule', () => {
    expect(
      formatHouseRules(['no_parties'], 'No Parties, No Pets', ['No Parties or Events', 'no pets'])
    ).toEqual(['No Parties or Events', 'No Pets']);
  });

  it('keeps commas inside parentheses when splitting strings', () => {
    expect(formatHouseRules('Quiet Hours (10 PM - 8 AM), No Shoes Inside')).toEqual([
      'Quiet Hours (10 PM - 8 AM)',
      'No Shoes Inside',
    ]);
  });

  it('parses JSON strings and enabled-flag objects', () => {
    expect(formatHouseRules('["no_pets","no_cooking"]')).toEqual(['No Pets', 'No Cooking']);
    expect(formatHouseRules({ no_smoking: true, no_pets: false })).toEqual(['No Smoking']);
  });

  it('tidies custom rules without lowercasing acronyms', () => {
    expect(formatHouseRules(['custom_check out by 11 AM.', '  - keep  gate locked '])).toEqual([
      'Check out by 11 AM',
      'Keep gate locked',
    ]);
  });

  it('ignores empty and placeholder values', () => {
    expect(formatHouseRules(null, undefined, '', '0', 0, [], {})).toEqual([]);
  });
});

describe('toHouseRuleSelection', () => {
  it('restores picker ids from server labels and keeps custom rules', () => {
    expect(
      toHouseRuleSelection(['No Parties or Events', 'Quiet Hours (10 PM - 8 AM)', 'No visitors after 9pm'])
    ).toEqual({ ids: ['no_parties', 'quiet_hours'], custom: ['No visitors after 9pm'] });
  });
});

describe('formatAdditionalRules', () => {
  it('splits lines, strips bullets and numbering, drops blanks', () => {
    expect(formatAdditionalRules('1. no loud music\n\n• Lights off at 11\n- turn off AC when leaving.')).toEqual([
      'No loud music',
      'Lights off at 11',
      'Turn off AC when leaving',
    ]);
  });

  it('normalises text before saving', () => {
    expect(normalizeAdditionalRulesText('  first rule  \n\n\n second rule ')).toBe('First rule\nSecond rule');
  });
});
