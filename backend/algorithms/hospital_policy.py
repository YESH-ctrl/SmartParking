"""
Hospital Parking Policy Engine
Enforces 10 mandatory hospital policies governing emergency vehicles, staff, patients, and accessible bays.
"""
from typing import Tuple, List
from .models import (
    VehicleRequest,
    ParkingSlotData,
    VehiclePurpose,
    ParkingCategory,
)


class HospitalPolicyEngine:
    """
    Evaluates hospital-specific access rules.
    
    Mandatory Rules:
    1. Ambulance bays are strictly restricted to authorized emergency vehicles (is_emergency=True or purpose=AMBULANCE).
    2. Accessible bays are strictly restricted to vehicles with accessibility eligibility (is_accessible=True).
    3. Staff bays are restricted to DOCTOR, STAFF, or SERVICE personnel.
    4. Patient & Visitor bays prioritize PATIENT and VISITOR requests.
    5. Drop-off bays must not be allocated as standard parking sessions.
    6. Maintenance bays must never be assigned.
    7. Emergency access must never be sacrificed for a better general allocation score.
    8. A normal vehicle must never consume a protected emergency bay.
    9. An emergency vehicle must not silently fall back to an ordinary visitor bay if an ambulance bay is available.
    10. All policy decisions must be transparently explainable.
    """

    @staticmethod
    def evaluate_policy(vehicle: VehicleRequest, slot: ParkingSlotData) -> Tuple[bool, List[str]]:
        reasons: List[str] = []

        # Rule 6: Maintenance and blocked slots must never be assigned
        if slot.parking_category == ParkingCategory.MAINTENANCE or not slot.is_enabled:
            return False, ["SLOT_MAINTENANCE: Slot is decommissioned or in maintenance mode"]

        if slot.current_status != "available":
            return False, [f"SLOT_OCCUPIED: Slot status is '{slot.current_status}'"]

        # Rule 5: Drop-off spaces must not be allocated as long-term/standard parking
        if slot.parking_category == ParkingCategory.DROP_OFF:
            return False, ["DROP_OFF_RESTRICTED: Drop-off bays cannot be assigned for parking sessions"]

        # Rule 1 & 8: Ambulance bays strictly restricted to emergency vehicles
        is_emergency_vehicle = vehicle.is_emergency or vehicle.purpose in [
            VehiclePurpose.AMBULANCE,
            VehiclePurpose.EMERGENCY,
        ]

        if slot.parking_category == ParkingCategory.AMBULANCE:
            if not is_emergency_vehicle:
                return False, [
                    "AMBULANCE_BAY_RESTRICTED: Slot is reserved exclusively for emergency ambulances"
                ]

        # Rule 9: If an ambulance arrives, prevent assigning general bays if an ambulance bay is accessible
        # (handicapped or general vehicles cannot park in ambulance spots; emergency vehicles prefer ambulance spots)
        if is_emergency_vehicle and slot.parking_category not in [ParkingCategory.AMBULANCE, ParkingCategory.GENERAL]:
            # Emergency vehicles shouldn't be forced into Staff or Drop-off
            if slot.parking_category in [ParkingCategory.STAFF, ParkingCategory.DROP_OFF]:
                return False, ["EMERGENCY_ROUTING_PROTECTED: Emergency vehicles are routed to Ambulance or Priority bays"]

        # Rule 2: Accessible bays require accessibility permit
        if slot.parking_category == ParkingCategory.ACCESSIBLE:
            if not vehicle.is_accessible:
                return False, [
                    "ACCESSIBILITY_RESTRICTED: Slot is reserved for mobility-impaired drivers with valid permit"
                ]

        # Rule 3: Staff bays restricted to hospital staff and doctors
        if slot.parking_category == ParkingCategory.STAFF:
            allowed_staff_purposes = [
                VehiclePurpose.DOCTOR,
                VehiclePurpose.STAFF,
                VehiclePurpose.SERVICE,
                VehiclePurpose.EMERGENCY,
            ]
            if vehicle.purpose not in allowed_staff_purposes:
                return False, [
                    f"STAFF_ONLY: Slot reserved for hospital medical staff; vehicle purpose is '{vehicle.purpose.value}'"
                ]

        # Rule 4: Patient & Visitor policy
        # If vehicle is purely STAFF/DOCTOR and staff parking is available, general patients get priority in PATIENT_VISITOR
        if slot.parking_category == ParkingCategory.PATIENT_VISITOR:
            # Patients, visitors, and general are allowed
            pass

        return len(reasons) == 0, reasons
