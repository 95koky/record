import { create } from 'zustand'
import type { RecordSchemas } from '@/types/api'
import type { DraftPhoto, DraftSpace, DraftSpaces, HouseDraft } from '@/features/capture/draftTypes'
import { boardToDraftSpaces } from '@/features/capture/hydrate'
import type { SpaceCode } from '@/features/capture/spaces'

type S = RecordSchemas

/**
 * 이 기기에서 만드는 입주 기록 초안.
 * 서버가 기억하는 값을 처음 한 번 깔고(hydrate), 이 세션에서 찍고 고른 것을 그 위에 쌓는다.
 * 사진 올리기 같은 쓰기 결과를 진행판에 바로 보여 주려는 화면용 거울이며, 확정 조건의 최종 판단은 서버가 한다.
 */
interface DraftState {
  recordId: string | null
  house: HouseDraft | null
  moveOutAlertDates: string[]
  spaces: DraftSpaces
  /** 서버 진행판을 이 기록으로 이미 한 번 깔았는지 */
  hydratedFor: string | null
  /** 최종확인의 "찍지 않은 곳을 확인했어요" 체크 */
  skippedChecked: boolean
  /** 확정 결과(확정되면 값이 생김) */
  confirmation: S['ConfirmRecordResponse'] | null
  additionDeadline: string | null

  startRecord: (recordId: string, house: HouseDraft, moveOutAlertDates: string[]) => void
  resumeRecord: (recordId: string, house?: HouseDraft) => void
  hydrateFromBoard: (board: S['ProgressBoardResponse']) => void
  setSpaceStatus: (code: SpaceCode, status: S['SpaceStatus'] | null) => void
  addPhoto: (photo: DraftPhoto) => void
  patchPhoto: (photoNo: string, patch: Partial<DraftPhoto>) => void
  removePhoto: (photoNo: string) => void
  setSkippedChecked: (checked: boolean) => void
  setConfirmation: (confirmation: S['ConfirmRecordResponse'], additionDeadline?: string) => void
  setAdditionDeadline: (deadline: string) => void
  reset: () => void
}

const initial = {
  recordId: null,
  house: null,
  moveOutAlertDates: [] as string[],
  spaces: {} as DraftSpaces,
  hydratedFor: null,
  skippedChecked: false,
  confirmation: null,
  additionDeadline: null,
}

function withSpace(spaces: DraftSpaces, code: SpaceCode, change: (space: DraftSpace) => DraftSpace): DraftSpaces {
  const current = spaces[code] ?? { status: null, photos: [] }
  return { ...spaces, [code]: change(current) }
}

export const useDraftStore = create<DraftState>((set) => ({
  ...initial,

  // 새 기록은 서버에 아직 사진이 없으므로 진행판을 다시 깔 필요가 없다
  startRecord: (recordId, house, moveOutAlertDates) =>
    set({ ...initial, recordId, house, moveOutAlertDates, hydratedFor: recordId }),

  resumeRecord: (recordId, house) =>
    set((state) => {
      if (state.recordId !== recordId) return { ...initial, recordId, house: house ?? null }
      // 같은 기록이면 지금 값은 그대로 두고, 비어 있던 집 정보(새로 열었을 때)만 채운다
      return !state.house && house ? { house } : state
    }),

  hydrateFromBoard: (board) =>
    set((state) => {
      if (state.hydratedFor === board.recordId) return state
      return { recordId: board.recordId, hydratedFor: board.recordId, spaces: boardToDraftSpaces(board) }
    }),

  setSpaceStatus: (code, status) =>
    set((state) => ({ spaces: withSpace(state.spaces, code, (space) => ({ ...space, status })) })),

  addPhoto: (photo) =>
    set((state) => ({
      spaces: withSpace(state.spaces, photo.spaceCode, (space) => ({ ...space, photos: [...space.photos, photo] })),
    })),

  patchPhoto: (photoNo, patch) =>
    set((state) => {
      const spaces: DraftSpaces = {}
      for (const code of Object.keys(state.spaces) as SpaceCode[]) {
        const space = state.spaces[code]!
        spaces[code] = {
          ...space,
          photos: space.photos.map((photo) => (photo.photoNo === photoNo ? { ...photo, ...patch } : photo)),
        }
      }
      return { spaces }
    }),

  removePhoto: (photoNo) =>
    set((state) => {
      const spaces: DraftSpaces = {}
      for (const code of Object.keys(state.spaces) as SpaceCode[]) {
        const space = state.spaces[code]!
        const removed = space.photos.find((photo) => photo.photoNo === photoNo)
        if (removed?.previewUrl) URL.revokeObjectURL(removed.previewUrl)
        spaces[code] = { ...space, photos: space.photos.filter((photo) => photo.photoNo !== photoNo) }
      }
      return { spaces }
    }),

  setSkippedChecked: (skippedChecked) => set({ skippedChecked }),
  setConfirmation: (confirmation, additionDeadline) =>
    set((state) => ({ confirmation, additionDeadline: additionDeadline ?? state.additionDeadline })),
  setAdditionDeadline: (additionDeadline) => set({ additionDeadline }),
  reset: () => set({ ...initial }),
}))
