/** Error controlado compartido por los módulos de barbería. */
export class CatalogoError extends Error {
 constructor(readonly status:number,readonly code:string,message:string){super(message);}
}
