import {afterEach,beforeEach,describe,expect,it,vi} from "vitest";
const state=vi.hoisted(()=>({role:"owner",authenticated:true}));
vi.mock("@/lib/auth/session",()=>({UnauthorizedError:class extends Error{},requireSession:async()=>{if(!state.authenticated){const{UnauthorizedError}=await import("@/lib/auth/session");throw new UnauthorizedError();}return{userId:"u",organizationId:"org",role:state.role};}}));
vi.mock("@/server/barberia/reservas",()=>({crearReserva:vi.fn(async()=>({bookings:[{id:"b"}]})),crearOferta:vi.fn(async()=>({offerToken:"a".repeat(64)})),moverReserva:vi.fn(async()=>({})),accionReserva:vi.fn(async()=>({})),disponibilidadReserva:vi.fn(async()=>({options:[],range:{complete:true}})),activarAgenda:vi.fn(async()=>({mode:"barber"}))}));
vi.mock("@/server/barberia/reservas-queries",()=>({listarReservas:vi.fn(async()=>({bookings:[],range:{complete:true}})),detalleReserva:vi.fn(async()=>({booking:{id:"b"},history:[]})),clientesAgenda:vi.fn(async()=>({contacts:[]})),crearClienteAgenda:vi.fn(async()=>({contact:{id:"c"}}))}));
import {reservasHandler} from "@/server/barberia/reservas-http";
const req=(method="GET",body?:unknown,origin="http://127.0.0.1:3400")=>new Request("http://127.0.0.1:3400/api?from=2030-01-01&to=2030-01-01",{method,headers:{origin,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{})});
describe("reservas API",()=>{
 beforeEach(()=>{vi.stubEnv("BARBERIA_CATALOGO","on");vi.stubEnv("APP_BASE_URL","http://127.0.0.1:3400");state.role="owner";state.authenticated=true;});afterEach(()=>vi.unstubAllEnvs());
 it("bandera apagada 404 antes de auth",async()=>{vi.stubEnv("BARBERIA_CATALOGO","");state.authenticated=false;expect((await reservasHandler("bookings")(req())).status).toBe(404);});
 it("sin sesión 401",async()=>{state.authenticated=false;expect((await reservasHandler("bookings")(req())).status).toBe(401);});
 it.each(["barber","otro"])("rol %s no lee ni escribe",async role=>{state.role=role;for(const method of ["GET","POST"])expect((await reservasHandler("bookings")(req(method,method==="POST"?{}:undefined))).status).toBe(403);});
 it("admin puede listar",async()=>{state.role="admin";expect((await reservasHandler("bookings")(req())).status).toBe(200);});
 it("rechaza Origin ajeno",async()=>{expect((await reservasHandler("bookings")(req("POST",{},"https://otro.example"))).status).toBe(403);});
 it("rechaza JSON inválido",async()=>{expect((await reservasHandler("bookings")(new Request("http://local",{method:"POST",body:"{"}))).status).toBe(422);});
 it("precio arbitrario no alcanza comando",async()=>{expect((await reservasHandler("bookings")(req("POST",{contactId:"c",offerToken:"a".repeat(64),operationKey:"7aad5fc4-e7ac-4b66-b25e-7383c3a44a2b",priceAmount:"1"}))).status).toBe(422);});
 it("crear responde 201, no 200",async()=>{expect((await reservasHandler("bookings")(req("POST",{contactId:"c",offerToken:"a".repeat(64),operationKey:"7aad5fc4-e7ac-4b66-b25e-7383c3a44a2b"}))).status).toBe(201);});
});
