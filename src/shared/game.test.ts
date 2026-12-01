import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyFinishedDay,
  applyGuess,
  emptyStats,
  evaluateGuess,
  newDayState,
  shareGrid,
  utcDayNumber,
} from './game.ts';

void describe('guess evaluation (duplicate letters)', () => {
  void it('all correct', () => {
    assert.deepEqual(evaluateGuess('rumah', 'rumah'), [
      'correct',
      'correct',
      'correct',
      'correct',
      'correct',
    ]);
  });

  void it('all absent', () => {
    assert.deepEqual(evaluateGuess('lebar', 'pintu'), [
      'absent',
      'absent',
      'absent',
      'absent',
      'absent',
    ]);
  });

  void it('mixed correct / present / absent', () => {
    // answer kabar, guess balap: b present, a correct, l absent, a correct, p absent
    assert.deepEqual(evaluateGuess('balap', 'kabar'), [
      'present',
      'correct',
      'absent',
      'correct',
      'absent',
    ]);
  });

  void it('duplicate guess letter, single answer letter: only one yellow', () => {
    // answer kamar (one m), guess makam: m present, a correct, k present, a correct, m absent
    assert.deepEqual(evaluateGuess('makam', 'kamar'), [
      'present',
      'correct',
      'present',
      'correct',
      'absent',
    ]);
  });

  void it('green takes priority over yellow for duplicates', () => {
    // answer bibir, guess bibit: b,i,b,i green; t absent (no t in answer)
    assert.deepEqual(evaluateGuess('bibit', 'bibir'), [
      'correct',
      'correct',
      'correct',
      'correct',
      'absent',
    ]);
  });

  void it('duplicate in answer, single in guess: one yellow only', () => {
    // answer abadi (a twice), guess karam: k absent, a present, r absent, a present, m absent
    assert.deepEqual(evaluateGuess('karam', 'abadi'), [
      'absent',
      'present',
      'absent',
      'present',
      'absent',
    ]);
  });

  void it('guess with more duplicates than the answer', () => {
    // answer sakit, guess kakak: k absent, a correct, k correct, a absent, k absent
    // (the two greens consume the answer's only a and k; the extra a/k go grey)
    assert.deepEqual(evaluateGuess('kakak', 'sakit'), [
      'absent',
      'correct',
      'correct',
      'absent',
      'absent',
    ]);
  });
});

void describe('applyGuess (win/loss)', () => {
  void it('applyGuess wins on the correct word and loses after 6 wrong guesses', () => {
    const day = newDayState(20000);
    const win = applyGuess(day, 'rumah', 'rumah');
    assert.equal(win.day.status, 'won');
    let cur = newDayState(20000);
    for (let i = 0; i < 5; i++) cur = applyGuess(cur, 'pintu', 'rumah').day;
    assert.equal(cur.status, 'playing');
    cur = applyGuess(cur, 'pintu', 'rumah').day;
    assert.equal(cur.status, 'lost');
    assert.equal(cur.guesses.length, 6);
  });
});

void describe('streak logic', () => {
  void it('consecutive days grow the streak', () => {
    let stats = emptyStats();
    const day1 = utcDayNumber(new Date('2026-11-29T12:00:00Z'));
    stats = applyFinishedDay(stats, day1, true, 3);
    assert.equal(stats.currentStreak, 1);
    assert.equal(stats.maxStreak, 1);
    assert.equal(stats.played, 1);
    assert.equal(stats.wins, 1);
    assert.deepEqual(stats.distribution, [0, 0, 1, 0, 0, 0]);
    const day2 = utcDayNumber(new Date('2026-11-30T12:00:00Z'));
    stats = applyFinishedDay(stats, day2, true, 4);
    assert.equal(stats.currentStreak, 2);
    assert.equal(stats.maxStreak, 2);
    assert.deepEqual(stats.distribution, [0, 0, 1, 1, 0, 0]);
  });

  void it('a missed day resets the streak to 1', () => {
    let stats = emptyStats();
    const day1 = utcDayNumber(new Date('2026-11-29T12:00:00Z'));
    stats = applyFinishedDay(stats, day1, true, 2);
    const day2 = utcDayNumber(new Date('2026-11-30T12:00:00Z'));
    stats = applyFinishedDay(stats, day2, true, 2);
    assert.equal(stats.currentStreak, 2);
    const day4 = utcDayNumber(new Date('2026-12-02T12:00:00Z'));
    stats = applyFinishedDay(stats, day4, true, 2);
    assert.equal(stats.currentStreak, 1);
    assert.equal(stats.maxStreak, 2);
    assert.equal(stats.played, 3);
    assert.equal(stats.wins, 3);
  });

  void it('a loss counts as played but resets the streak to 0', () => {
    let stats = emptyStats();
    const day1 = utcDayNumber(new Date('2026-11-29T12:00:00Z'));
    stats = applyFinishedDay(stats, day1, true, 3);
    assert.equal(stats.currentStreak, 1);
    assert.equal(stats.maxStreak, 1);
    const day2 = utcDayNumber(new Date('2026-11-30T12:00:00Z'));
    stats = applyFinishedDay(stats, day2, false, 6);
    assert.equal(stats.played, 2);
    assert.equal(stats.wins, 1);
    assert.equal(stats.currentStreak, 0);
    assert.equal(stats.maxStreak, 1);
    assert.deepEqual(stats.distribution, [0, 0, 1, 0, 0, 0]);
    // A win the next day starts a fresh streak of 1.
    const day3 = utcDayNumber(new Date('2026-12-01T12:00:00Z'));
    stats = applyFinishedDay(stats, day3, true, 2);
    assert.equal(stats.currentStreak, 1);
    assert.equal(stats.maxStreak, 1);
  });

  void it('a first-day loss counts as played with a zero streak', () => {
    let stats = emptyStats();
    const day1 = utcDayNumber(new Date('2026-11-29T12:00:00Z'));
    stats = applyFinishedDay(stats, day1, false, 6);
    assert.equal(stats.played, 1);
    assert.equal(stats.wins, 0);
    assert.equal(stats.currentStreak, 0);
    assert.equal(stats.maxStreak, 0);
    assert.deepEqual(stats.distribution, [0, 0, 0, 0, 0, 0]);
  });
});

void describe('share grid', () => {
  void it('renders the emoji grid', () => {
    const grid = shareGrid([
      ['present', 'correct', 'absent', 'correct', 'absent'],
      ['correct', 'correct', 'correct', 'correct', 'correct'],
    ]);
    assert.equal(grid, '🟨🟩⬜🟩⬜\n🟩🟩🟩🟩🟩');
  });
});
