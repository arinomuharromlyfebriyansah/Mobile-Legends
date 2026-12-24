/** What a sensible manager does before the window closes: renew every contract that has run out. */
export function renewExpired(STATE: any, finance: any): void {
  STATE.roster.forEach((p: any, i: number) => {
    if (p?.contract && !p.contract.isLoan && p.contract.seasonsLeft <= 0) finance.renewPlayerContract(i, finance.renewalAskJt(p), 2, 'STARTER');
  });
}
