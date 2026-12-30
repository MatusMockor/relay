export interface DoctorAdvice {
  readonly signIn: string;
  readonly signedAddress: string;
  readonly checkedAddress: string;
}

export const TERMINAL_ADVICE: DoctorAdvice = {
  signIn: 'Spusti: agent-bridge t3-sign-in',
  signedAddress: 'adresu v T3_MCP_URL',
  checkedAddress: 'adresu T3_MCP_URL',
};
