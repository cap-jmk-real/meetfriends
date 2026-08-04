declare module "opening_hours" {
  export default class OpeningHours {
    constructor(value: string, nominatimObject?: object, mode?: number);
    getState(date?: Date): boolean;
  }
}
