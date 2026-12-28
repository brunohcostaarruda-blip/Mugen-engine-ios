export interface AirRecoveryInput {
  falling: boolean;
  recoverable: boolean;
  airborne: boolean;
  inputPressed: boolean;
}
export function shouldAirRecover(input: AirRecoveryInput): boolean {
  return input.falling && input.recoverable && input.airborne && input.inputPressed;
}
