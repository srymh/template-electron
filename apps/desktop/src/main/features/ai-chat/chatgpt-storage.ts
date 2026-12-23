import { CHATGPT_SECRET_KEY } from '@repo/ai/chatgpt'

import type { SecretStorage } from '../../infra/safe-storage'

/**
 * 暗号化できるときは secret に、できないときは main のメモリーに保存する。
 * activate が呼ばれるまでキーチェーンにアクセスしない。
 * @param secrets - 暗号化ストレージ
 * @param canEncrypt - OS の暗号化を利用できるかの確認
 * @returns 資格情報の保存先と、再起動後も残るかの問い合わせ
 */
export function createChatGptStorage(
  secrets: Pick<SecretStorage, 'retrieveSecret' | 'storeSecret' | 'removeSecret'>,
  canEncrypt: () => boolean,
) {
  let persistent: boolean | undefined
  let sessionValue: string | null = null
  let activation: Promise<void> | undefined
  const activate = () => {
    if (activation) return activation
    activation = (async () => {
      persistent ??= canEncrypt()
      if (!persistent) return
      try {
        sessionValue = await secrets.retrieveSecret(CHATGPT_SECRET_KEY)
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
    })().catch((error) => {
      activation = undefined
      throw error
    })
    return activation
  }
  return {
    /** @returns 保存方式。サインインを開始するまでは undefined。OS には問い合わせない。 */
    isPersistent: () => persistent,
    /** @returns 暗号化の利用可否を確認し、保存済みの資格情報を読み込むと解決する。 */
    activate,
    /** @returns メモリー内の保存値。サインイン開始前や未接続の場合は null。 */
    async read() {
      return sessionValue
    },
    /**
     * @param value - 資格情報をまとめた JSON
     * @returns 保存が完了すると解決する。暗号化できない場合はディスクに書かない。
     */
    async write(value: string) {
      await activate()
      if (persistent) {
        await secrets.storeSecret(CHATGPT_SECRET_KEY, value)
      } else {
        // 過去の接続が再起動時に復活しないよう、旧保存値も消去する。
        await secrets.removeSecret(CHATGPT_SECRET_KEY)
      }
      sessionValue = value
    },
    /** @returns OS の暗号化確認を行わず、保存済み資格情報を消去すると解決する。 */
    async clear() {
      await secrets.removeSecret(CHATGPT_SECRET_KEY)
      sessionValue = null
    },
  }
}
