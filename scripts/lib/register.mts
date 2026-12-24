/** Hand in the assistant's MPL list when it is due: the one task of the day that cannot be passed. */
const at = (p: string): Promise<any> => import(new URL('../../src', import.meta.url).pathname + p);
const M = await at('/engine/mplList.ts');
export const register = (): void => { if (M.listDue()) M.submitList(M.suggestList()); };
