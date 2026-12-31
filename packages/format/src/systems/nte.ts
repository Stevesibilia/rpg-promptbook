import type { SystemInput } from '../systems.js';

// A test's difficulty and danger are words; the tables give their tokens. The
// words are the manual's (pp. 114-115) and the published adventures', in the
// feminine («una prova difficilissima») and in the masculine («è
// difficilissimo»).
export const nte: SystemInput = {
  id: 'nte',
  name: 'Not the End',
  tokenMark: 'b',
  tables: [
    {
      name: 'Difficoltà',
      columns: ['Parola', 'Gettoni'],
      rows: [
        ['facilissima', '1'],
        ['facilissimo', '1'],
        ['facile', '2'],
        ['media', '3'],
        ['normale', '3'],
        ['difficile', '4'],
        ['difficilissima', '5'],
        ['difficilissimo', '5'],
        ['quasi impossibile', '6'],
        ['impossibile', ''],
      ],
    },
    {
      name: 'Pericolo',
      columns: ['Parola', 'Esce con'],
      rows: [
        ['estremamente pericolosa', '1'],
        ['estremamente pericoloso', '1'],
        ['moltissimo pericolosa', '1'],
        ['moltissimo pericoloso', '1'],
        ['molto pericolosa', '2'],
        ['molto pericoloso', '2'],
        ['abbastanza pericolosa', '3'],
        ['abbastanza pericoloso', '3'],
        ['poco pericolosa', '4'],
        ['poco pericoloso', '4'],
        ['per niente pericolosa', ''],
        ['per niente pericoloso', ''],
      ],
    },
  ],
  kinds: [
    {
      name: 'Sfida',
      fields: [
        { key: 'Descrizione', block: 'text', show: 'none' },
        {
          key: 'Prove',
          block: 'rows',
          columns: [{ name: 'Azione' }, { name: 'Difficoltà', table: 'Difficoltà' }, { name: 'Pericolo', table: 'Pericolo' }],
          show: 'row',
          requirement: 'required',
        },
        { key: 'Sventure', block: 'list', style: 'line', show: 'row' },
        { key: 'Complicazioni', block: 'list', style: 'line', show: 'row' },
        { key: 'Approfondimenti', block: 'text', show: 'none' },
        { key: 'Regole speciali', block: 'text', show: 'row' },
      ],
    },
  ],
};
