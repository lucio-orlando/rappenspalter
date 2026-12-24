/** Which rows are card bills, payments of one, and pay. The shops themselves are in recognise/catalogue. */
export const CARD_ISSUERS = /\bVISECA\b|\bSWISSCARD\b|\bCEMBRA\b|\bCORN[EÈ]R ?CARD\b|\bKREDITKARTENRECHNUNG\b|\bCREDIT CARD BILL\b|\bUBS CARD CENTER\b/
export const CARD_PAYMENT_RECEIVED = /\bIHRE ZAHLUNG\b|\bZAHLUNGSEINGANG\b|\bPAYMENT RECEIVED\b|\bIHR ZAHLUNGSEINGANG\b|\bBESTEN DANK\b/
export const SALARY = /\bLOHN(ZAHLUNG)?\b|\bSAL[AÄ](E)?R(ZAHLUNG)?\b|\bSALARY\b|\bGEHALT\b|\bSALAIRE\b/
