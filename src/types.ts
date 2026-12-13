export interface Part { id: string; name: string; w: number; h: number; qty: number; rotate: boolean }
export interface Job { title: string; w: number; h: number; kerf: number; trim: number; parts: Part[] }
export interface Rect { x: number; y: number; w: number; h: number }
export interface Placement extends Rect { id: string; copy: number; rotated: boolean }
export interface Cut extends Rect { axis: 'x' | 'y'; at: number }
export interface Sheet { pieces: Placement[]; cuts: Cut[]; waste: Rect[] }
export interface Plan { sheets: Sheet[] }
