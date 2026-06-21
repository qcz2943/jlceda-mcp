/**
 * DryRun Interceptor — dry_run 预演拦截
 *
 * 写操作支持 dry_run 模式：AI 可以先预览操作会做什么，不实际执行。
 * 这让 AI 能在真正修改前验证操作的合理性。
 */

export class DryRunInterceptor {
  /**
   * 判断请求是否应该被拦截（仅预演不执行）
   * @returns 如果 dry_run=true，返回预演结果；否则返回 null 表示继续执行
   */
  intercept(command: string, params: unknown, dryRun?: boolean): { intercepted: true; preview: unknown } | null {
    if (!dryRun) return null;
    return {
      intercepted: true,
      preview: {
        dryRun: true,
        command,
        params,
        message: 'dry_run 模式：操作未实际执行，仅预览',
        wouldExecute: true,
      },
    };
  }
}
