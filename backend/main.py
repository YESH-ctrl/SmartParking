"""
FastAPI Parking Allocation Backend
Main entrypoint for intelligent multi-algorithm parking allocation microservice.
"""
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from .api.algorithm_routes import router as algo_router
from .api.allocation_routes import router as alloc_router
from .api.simulation_routes import router as sim_router

app = FastAPI(
    title="Intelligent Multi-Algorithm Hospital Parking Allocation API",
    version="2.4.0",
    description="Multi-objective, hospital-policy compliant parking allocation algorithms.",
)

# Enable CORS for frontend Vite development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include Routers
app.include_router(algo_router)
app.include_router(alloc_router)
app.include_router(sim_router)


@app.get("/health", summary="Health Check")
def health_check():
    return {
        "status": "online",
        "service": "hospital-parking-allocation-engine",
        "version": "2.4.0",
    }


@app.get("/", summary="Root Index")
def root_index():
    return {
        "message": "Intelligent Multi-Algorithm Hospital Parking Allocation Service",
        "docs_url": "/docs",
        "health_url": "/health",
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host="0.0.0.0", port=8000, reload=True)
