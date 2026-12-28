// A download's name, and why one could not be made (issue #870). A model dropped onto the model page as mid.stl keeps
// the file's name as its source, and filename() added the extension again: it was saved as mid.stl.stl. And the page
// told the maker to tick fewer parts after any failed download, whatever the cause: the one refusal fewer parts cure
// here, more things than one bed takes, is now marked (tooMany), so a program can tell it from the rest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { filename, bambu3mf } from '@rulecad/model-link';
import { box } from '../../../test/box.mjs';

test('a model whose source is mid.stl is saved as mid.stl, not mid.stl.stl', () => {
  assert.equal(filename({ title: 'mid', src: 'mid.stl' }, 'stl'), 'mid.stl');
});

test("a source that is a print file's name gives its extension up for the one asked for", () => {
  assert.equal(filename({ src: 'mid.stl' }, '3mf'), 'mid.3mf');
  assert.equal(filename({ src: 'MID.STL' }, 'stl'), 'MID.stl', 'in capitals too');
  assert.equal(filename({ src: 'plates/tray.3mf' }, 'stl'), 'tray.stl');
  assert.equal(filename({ src: 'mid.stl' }, 'stl', '2-4'), 'mid-2-4.stl', 'with what was picked');
  assert.equal(filename({ src: '.stl' }, 'stl'), 'model.stl', 'a source that is nothing but an extension');
});

test("a source from cad keeps all of its name: a version's dots are not an extension", () => {
  assert.equal(filename({ src: 'home/cap@0.6.0' }, 'stl'), 'cap@0.6.0.stl');
  assert.equal(filename({ src: 'home/cap@0.6.0+changes', set: 'pla,x1' }, '3mf'), 'cap@0.6.0-changes-pla-x1.3mf');
  assert.equal(filename({ title: 'A soap tray' }, 'stl'), 'A-soap-tray.stl');
  assert.equal(filename({}, 'stl'), 'model.stl');
});

// Two things 200 mm square: neither beside the other nor in rows do they fit a 256 mm bed
const big = (name) => ({ name, parts: [{ name, triangles: box([0, 0, 0], [200, 200, 5]) }] });

test('more things than one bed takes: the refusal is marked tooMany', async () => {
  await assert.rejects(bambu3mf([big('a'), big('b')]), (e) => {
    assert.equal(e.tooMany, true);
    assert.match(e.message, /these 2 objects don't fit side by side on one 256 × 256 mm bed/);
    return true;
  });
  assert.ok((await bambu3mf([big('a'), big('b')], { bed: 420 })).length > 0, 'on a bed that takes them, a file');
});

test('any other refusal of a 3MF is not marked as one of size', async () => {
  await assert.rejects(bambu3mf([big('a')], { bed: -1 }), (e) => {
    assert.equal(e.tooMany, undefined);
    assert.match(e.message, /the bed is a size in mm above 0/);
    return true;
  });
});
