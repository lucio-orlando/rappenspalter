import type { CategoryKey } from '../../categories.js'

export type Trust = 'sure' | 'ask'

/**
 * One shop per line, or one kind of shop when the name is null: name, the words banks write, and how sure it is.
 *
 * The words are separated by " | ", in capitals, without accents or signs ("H&M" is "H M"). An umlaut is written AE, OE,
 * UE and is found however the bank writes it. Only whole words are found; a star stands for more letters, at the end
 * ("RESTAURANT*") or at the beginning ("*APOTHEKE"). "COOP + TANKSTELLE" has anything in between.
 * "RICARDO.CH" needs its dot, unless it stands in front. "GRAB#" needs the star of a card text behind it: "GRAB* A-5X1".
 *
 * sure (when nothing is said) sorts by itself. purchase does not on a transfer, because it is also an everyday word: SHELL,
 * HOTEL. surname is a name people have, DENNER, LANDI: wherever money can go to a person it needs a sign of the shop, such
 * as AG, a branch number or a place behind it. ask is only proposed in Review.
 */
export type Line = readonly [name: string | null, words: string, trust?: Trust | 'purchase' | 'surname']
export type Lines = Readonly<Partial<Record<CategoryKey, readonly Line[]>>>
