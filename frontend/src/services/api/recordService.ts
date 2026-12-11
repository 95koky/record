import type { RecordSchemas } from '@/types/api'
import { recordClient } from './client'

export const recordService = {
  /** checkHealth: 서버와 연결되는지 가볍게 확인 */
  checkHealth: async (): Promise<RecordSchemas['HealthResponse']> => {
    const { data } = await recordClient.get<RecordSchemas['HealthResponse']>('/health')
    return data
  },
}
