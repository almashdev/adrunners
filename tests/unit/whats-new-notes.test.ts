import { describe, expect, it } from 'vitest'
import { checkNotes } from '@almash/kit/whatsnew'
import { STAFF_NOTES } from '@/features/whats-new/notes'

describe('release notes', () => { it('the staff notes are well formed', () => { expect(checkNotes(STAFF_NOTES)).toEqual([]) }) })
