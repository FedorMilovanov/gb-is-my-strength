'use strict';

const crypto = require('node:crypto');

function lineAt(buffer, offset) {
  let line = 1;
  for (let i = 0; i < Math.min(offset, buffer.length); i += 1) {
    if (buffer[i] === 0x0a) line += 1;
  }
  return line;
}

function contextAt(buffer, offset) {
  const start = Math.max(0, offset - 96);
  const end = Math.min(buffer.length, offset + 160);
  return buffer.subarray(start, end).toString('utf8')
    .replaceAll(String.fromCharCode(13), '[CR]')
    .replaceAll(String.fromCharCode(10), '[LF]');
}

function compareByteParity(generatedBytes, checkedInBytes) {
  const generatedHash = crypto.createHash('sha256').update(generatedBytes).digest('hex');
  const checkedInHash = crypto.createHash('sha256').update(checkedInBytes).digest('hex');
  let firstDifference = null;
  if (generatedHash !== checkedInHash) {
    const limit = Math.min(generatedBytes.length, checkedInBytes.length);
    let offset = 0;
    while (offset < limit && generatedBytes[offset] === checkedInBytes[offset]) offset += 1;
    firstDifference = {
      offset,
      generatedByte: offset < generatedBytes.length ? generatedBytes[offset] : null,
      checkedInByte: offset < checkedInBytes.length ? checkedInBytes[offset] : null,
      generatedLine: lineAt(generatedBytes, offset),
      checkedInLine: lineAt(checkedInBytes, offset),
      generatedContext: contextAt(generatedBytes, offset),
      checkedInContext: contextAt(checkedInBytes, offset),
    };
  }
  return { generatedHash, checkedInHash, firstDifference };
}

module.exports = { compareByteParity };
