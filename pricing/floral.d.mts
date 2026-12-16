export type FloralLook = {
  id:string
  name:string
  vehicle:string
  detail:string
  palette:Readonly<Record<string,string>>
  flowers:string
  accents:string
}
export const floralLooks:readonly FloralLook[]
export function findFloralLook(id:unknown):FloralLook | undefined
