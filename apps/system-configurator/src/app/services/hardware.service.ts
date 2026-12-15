import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';

export interface ChassisSpecifications {
  formFactor: string;
  maxPower: string;
  noiseLevel: string;
  dimensions: string;
}

export interface Chassis {
  id: string;
  type: 'XS' | 'S' | 'M' | 'L';
  useCase: 'cloud' | 'nas' | 'dev' | 'hybrid' | 'enterprise';
  name: string;
  description: string;
  basePrice: number;
  specifications: ChassisSpecifications;
  isActive: boolean;
}

/** Public catalog fields safe to display before an owner issues a firm quote. */
export interface HardwareTier {
  id: string;
  tierNumber: number;
  name: string;
  formFactor: string;
  hardware: string;
  ram: string;
  storage: string;
  network: string;
  powerAndProtection: string;
  aiAccelerator?: string;
  targetUsers: string;
  configuratorPreset: string;
}

export interface Component {
  id: string;
  type: 'cpu' | 'ram' | 'storage' | 'gpu';
  name: string;
  description: string;
  basePrice: number;
  sellingPrice: number;
  specs: Record<string, string | number>;
  compatibleWith: string[];
  inStock: boolean;
  isActive: boolean;
}

export interface CompatibleComponents {
  cpu: Component[];
  ram: Component[];
  storage: Component[];
  gpu: Component[];
}

export interface ConfigurationDto {
  chassisId: string;
  chassisType: string;
  useCase: string;
  cpuId: string;
  ramId: string;
  storageIds: string[];
  gpuId?: string;
}

export interface PriceBreakdown {
  chassisPrice: number;
  cpuPrice: number;
  ramPrice: number;
  storagePrice: number;
  gpuPrice: number;
  casePrice: number;
  accessoriesPrice: number;
  assemblyFee: number;
  totalPrice: number;
}

@Injectable({
  providedIn: 'root',
})
export class HardwareService {
  private readonly apiUrl = '/api/hardware';
  private readonly http = inject(HttpClient);

  getChassis(): Observable<Chassis[]> {
    return this.http.get<Chassis[]>(`${this.apiUrl}/chassis`);
  }

  getTiers(): Observable<HardwareTier[]> {
    return this.http.get<HardwareTier[]>(`${this.apiUrl}/tiers`);
  }

  getChassisById(id: string): Observable<Chassis> {
    return this.http.get<Chassis>(`${this.apiUrl}/chassis/${id}`);
  }

  getCompatibleComponents(chassisId: string): Observable<CompatibleComponents> {
    return this.http.get<CompatibleComponents>(
      `${this.apiUrl}/chassis/${chassisId}/compatible`
    );
  }

  calculatePrice(config: ConfigurationDto): Observable<PriceBreakdown> {
    return this.http.post<PriceBreakdown>(
      `${this.apiUrl}/pricing/calculate`,
      config
    );
  }
}
