declare module 'lunar-javascript' {
  export interface Lunar {
    getYear(): number;
    getMonth(): number;
    getDay(): number;
    getMonthInChinese(): string;
    getDayInChinese(): string;
    getYearInGanZhi(): string;
    getYearShengXiao(): string;
    getJieQi(): string;
    getFestivals(): string[];
    getOtherFestivals(): string[];
  }

  export interface Solar {
    getLunar(): Lunar;
    getFestivals(): string[];
    getOtherFestivals(): string[];
  }

  export interface Holiday {
    getName(): string;
    isWork(): boolean;
    getTarget(): string;
    getDay(): string;
  }

  export const Solar: {
    fromYmd(year: number, month: number, day: number): Solar;
    fromDate(date: Date): Solar;
  };

  export const HolidayUtil: {
    getHoliday(year: number, month: number, day: number): Holiday | null;
  };
}
