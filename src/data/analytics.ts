let delivery=Promise.resolve()

function record(path:string, data?:object){
  delivery=delivery.then(async()=>{
    await fetch('/api/'+path,{
      method:'POST',keepalive:true,
      ...(data && {headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    })
  }).catch(()=>{})
}

export function recordPageView(){
  record('visit')
}

export function recordVehicleInterest(vehicleId:string){
  record('vehicle-interest',{vehicleId})
}
