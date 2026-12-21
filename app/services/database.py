# PhishGuard - Database Service
# Database operations and queries

from sqlalchemy.orm import Session
from sqlalchemy import desc
from typing import List, Optional
import json

from app.models.models import Scan
from app.schemas.schemas import ScanRecord, ScansList
from app.services.analyzer import URLAnalyzerService
from app.core.logging_config import logger


class DatabaseService:
    """Handle database operations"""

    @staticmethod
    def create_manual_scan(db: Session, url: str, analyst_notes: str) -> ScanRecord:
        """Analyze a manually entered URL and save its analyst rationale."""
        analysis = URLAnalyzerService.analyze_url(
            url, db=db, analyst_notes=analyst_notes.strip()
        )
        scan = db.query(Scan).filter(Scan.scan_id == analysis.scan_id).one()
        return ScanRecord.from_orm(scan)

    @staticmethod
    def update_scan(
        db: Session,
        scan_id: str,
        url: str,
        analyst_notes: str
    ) -> Optional[ScanRecord]:
        """Reanalyze an edited URL while preserving the record identity."""
        scan = db.query(Scan).filter(Scan.scan_id == scan_id).first()
        if not scan:
            return None

        analysis = URLAnalyzerService.analyze_url(url)
        details = analysis.technical_details or {}
        scan.url = analysis.url
        scan.risk_score = analysis.risk_score
        scan.risk_level = analysis.risk_level
        scan.detected_features = json.dumps(analysis.indicators)
        scan.scoring_breakdown = json.dumps(
            [item.model_dump() for item in analysis.scoring_breakdown or []]
        )
        scan.recommendations = analysis.recommendations
        scan.domain = details.get("domain")
        scan.domain_length = details.get("domain_length")
        scan.url_length = details.get("url_length")
        scan.analyst_notes = analyst_notes.strip()

        try:
            db.commit()
            db.refresh(scan)
            return ScanRecord.from_orm(scan)
        except Exception:
            db.rollback()
            raise
    
    @staticmethod
    def get_scan_by_id(db: Session, scan_id: str) -> Optional[ScanRecord]:
        """Get scan by ID"""
        try:
            scan = db.query(Scan).filter(Scan.scan_id == scan_id).first()
            if scan:
                return ScanRecord.from_orm(scan)
            return None
        except Exception as e:
            logger.error(f"Database query error: {e}")
            return None
    
    @staticmethod
    def get_all_scans(
        db: Session,
        skip: int = 0,
        limit: int = 50,
        risk_level: Optional[str] = None
    ) -> ScansList:
        """Get all scans with optional filtering"""
        try:
            query = db.query(Scan).order_by(desc(Scan.created_at))
            
            # Filter by risk level if provided
            if risk_level:
                query = query.filter(Scan.risk_level == risk_level)
            
            total = query.count()
            scans = query.offset(skip).limit(limit).all()
            
            return ScansList(
                total=total,
                scans=[ScanRecord.from_orm(scan) for scan in scans]
            )
        except Exception as e:
            logger.error(f"Database query error: {e}")
            return ScansList(total=0, scans=[])
    
    @staticmethod
    def search_scans(db: Session, query: str, skip: int = 0, limit: int = 50) -> ScansList:
        """Search scans by URL"""
        try:
            scans = db.query(Scan).filter(
                Scan.url.ilike(f"%{query}%")
            ).order_by(desc(Scan.created_at)).offset(skip).limit(limit).all()
            
            total = db.query(Scan).filter(
                Scan.url.ilike(f"%{query}%")
            ).count()
            
            return ScansList(
                total=total,
                scans=[ScanRecord.from_orm(scan) for scan in scans]
            )
        except Exception as e:
            logger.error(f"Search error: {e}")
            return ScansList(total=0, scans=[])
    
    @staticmethod
    def delete_scan(db: Session, scan_id: str) -> bool:
        """Delete a scan record"""
        try:
            scan = db.query(Scan).filter(Scan.scan_id == scan_id).first()
            if scan:
                db.delete(scan)
                db.commit()
                logger.info(f"Scan deleted: {scan_id}")
                return True
            return False
        except Exception as e:
            logger.error(f"Delete error: {e}")
            db.rollback()
            return False
    
    @staticmethod
    def delete_all_scans(db: Session) -> int:
        """Delete all scan records"""
        try:
            count = db.query(Scan).delete()
            db.commit()
            logger.info(f"All scans deleted: {count} records")
            return count
        except Exception as e:
            logger.error(f"Delete all error: {e}")
            db.rollback()
            return 0
